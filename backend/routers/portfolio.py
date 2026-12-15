"""Batch endpoints for many tickers: prices, dividends, sectors and next earnings dates."""

from collections.abc import Callable
from datetime import UTC, date, datetime
from typing import Any, Literal

import yfinance as yf
from fastapi import APIRouter, Query, Response

from ..cache import FUNDAMENTALS, PRICES, TECHNICALS, cache_get, cache_set, cdn_header
from ..helpers import normalise_sector, sf
from ..models import (
    BulkPricesResponse,
    BulkSectorsResponse,
    DividendsResponse,
    EarningsResponse,
    HistoryResponse,
)
from ..validation import TickerList, parse_tickers

router = APIRouter(prefix="/api")

_SKIP = object()  # fallback meaning "leave this ticker out of the response"


def _bulk(
    tickers: str,
    response: Response,
    namespace: str,
    policy: tuple[int, int],
    fetch: Callable[[str], Any],
    fallback: Any,
) -> dict:
    """Run `fetch` for each ticker, caching each one separately.

    `fetch` returns the ticker's value, or None / raises when Yahoo had nothing,
    in which case `fallback` is used (or the key is left out for _SKIP). The CDN
    header is only set when every ticker succeeded.
    """
    result = {}
    all_ok = True
    for t in parse_tickers(tickers):
        value = cache_get(namespace, t)
        if value is None:
            try:
                value = fetch(t)
            except Exception:
                value = None
            if value is None:
                all_ok = False
                if fallback is _SKIP:
                    continue
                value = dict(fallback) if isinstance(fallback, dict) else fallback
            else:
                cache_set(namespace, t, value, policy[0])
        result[t] = value
    if all_ok:
        response.headers["Cache-Control"] = cdn_header(policy)
    return result


def _dividend(t: str) -> dict:
    info = yf.Ticker(t).info
    dps = info.get("dividendRate") or info.get("trailingAnnualDividendRate") or 0.0
    dy = info.get("dividendYield") or 0.0
    return {
        "dps": round(float(sf(dps) or 0.0), 4),
        "yield": round(float(sf(dy) or 0.0), 6),
    }


def _price(t: str) -> float | None:
    stock = yf.Ticker(t)
    price = None
    try:
        price = stock.fast_info.get("last_price") or stock.fast_info.get("previousClose")
    except Exception:
        pass
    if not price:
        hist = stock.history(period="2d", interval="1d")
        if not hist.empty:
            hist = hist.dropna(subset=["Close"])
            if not hist.empty:
                price = float(hist["Close"].iloc[-1])
    if not price:
        info = stock.info
        price = (
            info.get("regularMarketPrice") or info.get("previousClose") or info.get("currentPrice")
        )

    clean_p = sf(price)
    return round(float(clean_p), 2) if clean_p is not None else None


def _sector(t: str) -> dict:
    info = yf.Ticker(t).info
    qt = info.get("quoteType", "EQUITY")
    sector = normalise_sector(info.get("sector")) if qt != "ETF" else None
    return {"quoteType": qt, "sector": sector}


def _earnings(t: str) -> dict:
    """The first scheduled earnings date from today on, or None (ETFs have none)."""
    calendar = yf.Ticker(t).calendar or {}
    dates = calendar.get("Earnings Date") or []
    if not isinstance(dates, list | tuple):
        dates = [dates]
    today = datetime.now(UTC).date()
    upcoming = sorted(
        d.date() if isinstance(d, datetime) else d
        for d in dates
        if isinstance(d, date) and (d.date() if isinstance(d, datetime) else d) >= today
    )
    return {"date": upcoming[0].isoformat() if upcoming else None}


# portfolio growth chart range -> (yfinance period, interval)
HISTORY_RANGES = {
    "1D": ("1d", "5m"),
    "1W": ("5d", "30m"),
    "1M": ("1mo", "1d"),
    "3M": ("3mo", "1d"),
    "1Y": ("1y", "1d"),
}
HistoryRange = Literal["1D", "1W", "1M", "3M", "1Y"]


def _history_fetcher(range_: str) -> Callable[[str], list | None]:
    period, interval = HISTORY_RANGES[range_]

    def fetch(t: str) -> list | None:
        hist = yf.Ticker(t).history(period=period, interval=interval)
        if hist is None or hist.empty:
            return None
        hist = hist.dropna(subset=["Close"])
        points = [{"t": d.isoformat(), "c": round(float(c), 4)} for d, c in hist["Close"].items()]
        return points or None

    return fetch


@router.get("/dividends", response_model=DividendsResponse, response_model_exclude_unset=True)
def get_dividends(tickers: TickerList, response: Response):
    return _bulk(tickers, response, "dividend", FUNDAMENTALS, _dividend, {"dps": 0.0, "yield": 0.0})


@router.get("/bulk_prices", response_model=BulkPricesResponse, response_model_exclude_unset=True)
def get_bulk_prices(tickers: TickerList, response: Response):
    return _bulk(tickers, response, "price", PRICES, _price, _SKIP)


@router.get("/bulk_sectors", response_model=BulkSectorsResponse, response_model_exclude_unset=True)
def get_bulk_sectors(tickers: TickerList, response: Response):
    return _bulk(
        tickers,
        response,
        "sector",
        FUNDAMENTALS,
        _sector,
        {"quoteType": "EQUITY", "sector": None},
    )


@router.get("/earnings", response_model=EarningsResponse, response_model_exclude_unset=True)
def get_earnings(tickers: TickerList, response: Response):
    return _bulk(tickers, response, "earnings", FUNDAMENTALS, _earnings, {"date": None})


@router.get("/history", response_model=HistoryResponse, response_model_exclude_unset=True)
def get_history(
    tickers: TickerList,
    response: Response,
    range: HistoryRange = Query("1M", description="Growth chart range"),  # noqa: A002
):
    """Closing prices per ticker for the portfolio growth chart, oldest first.

    Tickers Yahoo has no history for are left out; the chart prices those at
    their live price instead.
    """
    policy = PRICES if range in ("1D", "1W") else TECHNICALS
    return _bulk(tickers, response, f"history:{range}", policy, _history_fetcher(range), _SKIP)
