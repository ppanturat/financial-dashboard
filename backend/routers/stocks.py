"""Single-stock endpoints: chart + metrics, ETF holdings, technicals, statements, valuation."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pandas as pd
import yfinance as yf
from fastapi import APIRouter

from ..cache import FUNDAMENTALS, PRICES, TECHNICALS, cached
from ..helpers import normalise_sector, sf
from ..models import (
    EtfHolding,
    FinancialsResponse,
    StockDataResponse,
    TechnicalsResponse,
    ValuationResponse,
)
from ..quant import _build_quant_model_inputs, annual_rd_and_gross_profit
from ..validation import Ticker

router = APIRouter(prefix="/api")

# description sent by /api/data when Yahoo failed; such responses are never cached
DATA_UNAVAILABLE = "Data temporarily unavailable."


# past quarter-end P/Es needed before /api/valuation gives a verdict
MIN_PE_HISTORY = 2

# rows sent by /api/technicals: enough for RSI warm-up (see get_technicals)
TECHNICALS_DAYS = 250


def _naive(ts: pd.Timestamp) -> pd.Timestamp:
    return ts.tz_localize(None) if ts.tz is not None else ts


NEW_YORK = ZoneInfo("America/New_York")
MARKET_CLOSE_HOUR = 16  # regular session ends 16:00 New York time


def _drop_in_progress_bar(hist: pd.DataFrame, now: datetime | None = None) -> pd.DataFrame:
    """Drop today's daily bar while the US session is still open.

    During trading hours Yahoo's last daily bar holds only the volume traded so
    far, so comparing it with full-day averages made the volume test fail all
    day. The technical trigger is a close-of-day signal, so it uses the last
    completed session until the market closes.
    """
    if hist.empty:
        return hist
    now = (now or datetime.now(NEW_YORK)).astimezone(NEW_YORK)
    last = hist.index[-1]
    last_day = (last.tz_convert(NEW_YORK) if last.tz is not None else last).date()
    if last_day == now.date() and now.hour < MARKET_CLOSE_HOUR:
        return hist.iloc[:-1]
    return hist


def _no_error(result) -> bool:
    return "error" not in result


@router.get("/data/{ticker}", response_model=StockDataResponse, response_model_exclude_unset=True)
@cached(PRICES, ok=lambda r: r["description"] != DATA_UNAVAILABLE)
def get_market_data(ticker: Ticker, timeframe: str = "1M"):
    try:
        stock = yf.Ticker(ticker)
        period_map = {"1W": "5d", "1M": "1mo", "6M": "6mo", "1Y": "1y", "ALL": "max"}
        # weekly bars for ALL keep decades of history to a few thousand points
        interval_map = {"1W": "15m", "1M": "1d", "6M": "1d", "1Y": "1d", "ALL": "1wk"}

        hist = stock.history(
            period=period_map.get(timeframe, "1mo"), interval=interval_map.get(timeframe, "1d")
        )
        chart_data = []
        if not hist.empty:
            # drop NaN prices to avoid JSON serialization errors
            hist = hist.dropna(subset=["Close"])
            chart_data = [
                {"timestamp": d.isoformat(), "price": round(float(r["Close"]), 2)}
                for d, r in hist.iterrows()
            ]

        info = stock.info
        quote_type = info.get("quoteType", "EQUITY")

        metrics = None
        altman_inputs = None
        piotroski_inputs = None
        beneish_inputs = None

        if quote_type != "ETF":
            cash = info.get("totalCash", 0)
            debt = info.get("totalDebt", 0)
            wcr = round(cash / debt, 4) if debt and debt > 0 else (999 if cash else None)

            forward_pe = info.get("forwardPE")
            if forward_pe is not None and forward_pe < 0:
                forward_pe = None

            trailing_pe = info.get("trailingPE")
            if trailing_pe is not None and trailing_pe < 0:
                trailing_pe = None

            # Yahoo reports debtToEquity as a percentage (150 = 1.5x); the
            # tile and its scale are in plain ratio terms
            dte = info.get("debtToEquity")
            dte = dte / 100 if isinstance(dte, int | float) else None

            # `info` has no R&D figure, so take R&D and gross profit from the
            # same annual income statement
            try:
                rd, gross_profit = annual_rd_and_gross_profit(stock.financials)
            except Exception:
                rd, gross_profit = None, None
            if gross_profit is None:
                gross_profit = info.get("grossProfits")

            metrics = {
                "war_chest_ratio": sf(wcr),
                "fcf": sf(info.get("freeCashflow"), 0),
                "gross_margin": sf(info.get("grossMargins")),
                "operating_margin": sf(info.get("operatingMargins")),
                "net_margin": sf(info.get("profitMargins")),
                "forward_pe": sf(forward_pe, 2),
                "trailing_pe": sf(trailing_pe, 2),
                "ps_ratio": sf(info.get("priceToSalesTrailing12Months"), 2),
                "pb_ratio": sf(info.get("priceToBook"), 2),
                "revenue_yoy": sf(info.get("revenueGrowth")),
                "earnings_yoy": sf(info.get("earningsGrowth")),
                "debt_to_equity": sf(dte, 2),
                "current_ratio": sf(info.get("currentRatio"), 2),
                "roe": sf(info.get("returnOnEquity")),
                "roa": sf(info.get("returnOnAssets")),
                "short_ratio": sf(info.get("shortRatio"), 2),
                "insider_pct": sf(info.get("heldPercentInsiders")),
                "institution_pct": sf(info.get("heldPercentInstitutions")),
                "total_cash": sf(info.get("totalCash"), 0),
                "total_debt": sf(info.get("totalDebt"), 0),
                "revenue": sf(info.get("totalRevenue"), 0),
                "research_development": sf(rd, 0),
                "gross_profit": sf(gross_profit, 0),
            }

            # Altman Z / Piotroski F / Beneish M raw inputs — pulled from the
            # two most recent annual balance_sheet/financials/cashflow columns.
            # Each sub-object is None (not partially filled) if any required
            # field for that model is unavailable.
            try:
                altman_inputs, piotroski_inputs, beneish_inputs = _build_quant_model_inputs(
                    stock, info
                )
            except Exception as e:
                print(f"Error building quant model inputs for {ticker}: {e}")
                altman_inputs = piotroski_inputs = beneish_inputs = None

        sector = normalise_sector(info.get("sector"))

        return {
            "quoteType": quote_type,
            "sector": sector,
            "chart": chart_data,
            "metrics": metrics,
            "description": info.get("longBusinessSummary", ""),
            "altman_inputs": altman_inputs,
            "piotroski_inputs": piotroski_inputs,
            "beneish_inputs": beneish_inputs,
        }
    except Exception as e:
        print(f"Error fetching data for {ticker}: {e}")
        # safe fallback so the frontend still gets a valid response on crash
        return {
            "quoteType": "EQUITY",
            "sector": None,
            "chart": [],
            "metrics": None,
            "description": DATA_UNAVAILABLE,
            "altman_inputs": None,
            "piotroski_inputs": None,
            "beneish_inputs": None,
        }


@router.get(
    "/etf-holdings/{ticker}", response_model=list[EtfHolding], response_model_exclude_unset=True
)
@cached(FUNDAMENTALS, ok=bool)  # [] means error or not an ETF
def get_etf_holdings(ticker: Ticker):
    try:
        stock = yf.Ticker(ticker)
        df = stock.funds_data.top_holdings
        if df is None or df.empty:
            return []
        result = []
        for symbol, row in df.iterrows():
            weight = sf(row.get("Holding Percent", 0)) or 0
            result.append(
                {
                    "ticker": str(symbol),
                    "weight": round(float(weight), 6),
                    "name": str(row.get("Name", "")) or None,
                }
            )
        result.sort(key=lambda x: x["weight"], reverse=True)
        return result[:25]
    except Exception:
        return []


# ── Financial statements ─────────────────────────────────────────────────────


@router.get(
    "/technicals/{ticker}", response_model=TechnicalsResponse, response_model_exclude_unset=True
)
@cached(TECHNICALS, ok=lambda r: bool(r["dates"]))
def get_technicals(ticker: Ticker):
    """raw daily close + volume history for the TechnicalTriggerModule (RSI/SMA/volume).

    About a year of trading days, oldest first. SMA-50 and the 20-day volume
    average only need 50 rows, but Wilder's RSI is recursive and needs ~100+
    bars of warm-up before it matches what charting sites show.
    """
    try:
        stock = yf.Ticker(ticker)
        hist = stock.history(period="1y", interval="1d")
        hist = hist.dropna(subset=["Close", "Volume"])
        # today's half-traded bar would fail the volume test all day
        hist = _drop_in_progress_bar(hist).tail(TECHNICALS_DAYS)

        return {
            "dates": [d.strftime("%Y-%m-%d") for d in hist.index],
            "closes": [sf(c, 4) for c in hist["Close"]],
            "volumes": [int(v) for v in hist["Volume"]],
        }
    except Exception as e:
        print(f"Error fetching technicals for {ticker}: {e}")
        return {"dates": [], "closes": [], "volumes": []}


@router.get(
    "/financials/{ticker}", response_model=FinancialsResponse, response_model_exclude_unset=True
)
@cached(FUNDAMENTALS, ok=_no_error)
def get_financials(ticker: Ticker):
    try:
        stock = yf.Ticker(ticker)
        info = stock.info

        def df_to_records(df: pd.DataFrame | None) -> list[dict]:
            if df is None or df.empty:
                return []
            result = {}
            for col in df.columns:
                period_str = col.strftime("%Y-%m-%d") if hasattr(col, "strftime") else str(col)
                result[period_str] = {
                    idx: (
                        None if pd.isna(val) else int(val) if abs(val) > 1 else round(float(val), 6)
                    )
                    for idx, val in df[col].items()
                }
            return result

        income_stmt = df_to_records(stock.income_stmt)
        balance_sheet = df_to_records(stock.balance_sheet)
        cash_flow = df_to_records(stock.cashflow)

        forward_pe = info.get("forwardPE")
        if forward_pe is not None and forward_pe < 0:
            forward_pe = None

        return {
            "ticker": ticker.upper(),
            "forward_pe": sf(forward_pe, 2),
            "trailing_pe": sf(info.get("trailingPE"), 2),
            "income_stmt": income_stmt,
            "balance_sheet": balance_sheet,
            "cash_flow": cash_flow,
        }
    except Exception as e:
        return {"error": str(e), "ticker": ticker.upper()}


# ── Valuation comparison ─────────────────────────────────────────────────────


@router.get(
    "/valuation/{ticker}", response_model=ValuationResponse, response_model_exclude_unset=True
)
@cached(FUNDAMENTALS, ok=_no_error)
def get_valuation_context(ticker: Ticker):
    try:
        stock = yf.Ticker(ticker)
        info = stock.info

        current_fpe = info.get("forwardPE")
        if current_fpe is not None and current_fpe < 0:
            current_fpe = None

        quarterly_income = stock.quarterly_income_stmt
        # daily closes so each quarter-end gets the close on (or just before)
        # that date; quarterly bars are labelled by quarter start and closed
        # three months later
        price_hist = stock.history(period="3y", interval="1d")
        price_hist = price_hist.dropna(subset=["Close"])
        # yfinance price history is tz-aware but statement dates are tz-naive
        price_dates = price_hist.index
        if getattr(price_dates, "tz", None) is not None:
            price_dates = price_dates.tz_localize(None)

        historical_pes = []
        latest_ttm_eps = None

        if quarterly_income is not None and not quarterly_income.empty and not price_hist.empty:
            eps_row = None
            for candidate in ["Diluted EPS", "Basic EPS", "EPS"]:
                if candidate in quarterly_income.index:
                    eps_row = quarterly_income.loc[candidate]
                    break

            if eps_row is not None:
                # yfinance lists quarters newest first: sort oldest first so a
                # window of four ends at the date it is priced on
                eps_row = eps_row.sort_index(key=lambda idx: pd.to_datetime(idx))
                for i in range(3, len(eps_row)):
                    window = eps_row.iloc[i - 3 : i + 1]
                    # a missing quarter would make a 3-quarter "TTM" EPS
                    if window.isna().any():
                        continue
                    ttm_eps = float(window.sum())
                    latest_ttm_eps = ttm_eps
                    if ttm_eps > 0:
                        period_date = _naive(pd.Timestamp(eps_row.index[i]))
                        price_idx = price_dates.searchsorted(period_date, side="right") - 1
                        if 0 <= price_idx < len(price_hist):
                            price = float(price_hist["Close"].iloc[price_idx])
                            implied_pe = price / ttm_eps
                            if 3 < implied_pe < 500:
                                historical_pes.append(implied_pe)

        # Compare like with like: today's price over the latest TTM EPS, against
        # the same trailing P/E at each past quarter end. (This used to compare
        # the forward P/E with past trailing P/Es, which flags most growing
        # companies as discounted.)
        current_pe = None
        if latest_ttm_eps is not None and latest_ttm_eps > 0 and not price_hist.empty:
            current_pe = float(price_hist["Close"].iloc[-1]) / latest_ttm_eps
        elif latest_ttm_eps is None:
            tpe = info.get("trailingPE")
            current_pe = float(tpe) if tpe and tpe > 0 else None

        # a "median" of one quarter is just one past P/E, not a history
        enough_history = len(historical_pes) >= MIN_PE_HISTORY
        historical_median_pe = float(pd.Series(historical_pes).median()) if enough_history else None

        discount_pct = None
        valuation_flag = None

        if current_pe and historical_median_pe:
            discount_pct = (current_pe - historical_median_pe) / historical_median_pe
            if discount_pct <= -0.20:
                valuation_flag = "Deep Discount"
            elif discount_pct >= 0.25:
                valuation_flag = "Heavy Premium"
            else:
                valuation_flag = "Fair Value"

        return {
            "ticker": ticker.upper(),
            "current_forward_pe": sf(current_fpe, 2),
            "current_pe": sf(current_pe, 2),
            "history_points": len(historical_pes),
            "historical_median_pe": sf(historical_median_pe, 2),
            "discount_pct": sf(discount_pct, 4),
            "valuation_flag": valuation_flag,
        }
    except Exception as e:
        return {"ticker": ticker.upper(), "error": str(e)}
