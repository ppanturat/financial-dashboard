"""Batch endpoints the Portfolio tab uses: prices, dividends and sectors for many tickers."""

import yfinance as yf
from fastapi import APIRouter

from ..helpers import normalise_sector, sf
from ..models import BulkPricesResponse, BulkSectorsResponse, DividendsResponse
from ..validation import TickerList, parse_tickers

router = APIRouter(prefix="/api")


@router.get("/dividends", response_model=DividendsResponse, response_model_exclude_unset=True)
def get_dividends(tickers: TickerList):
    ticker_list = parse_tickers(tickers)
    result = {}
    for t in ticker_list:
        try:
            stock = yf.Ticker(t)
            info = stock.info
            dps = info.get("dividendRate") or info.get("trailingAnnualDividendRate") or 0.0
            dy = info.get("dividendYield") or 0.0
            result[t] = {
                "dps": round(float(sf(dps) or 0.0), 4),
                "yield": round(float(sf(dy) or 0.0), 6),
            }
        except Exception:
            result[t] = {"dps": 0.0, "yield": 0.0}
    return result


@router.get("/bulk_prices", response_model=BulkPricesResponse, response_model_exclude_unset=True)
def get_bulk_prices(tickers: TickerList):
    ticker_list = parse_tickers(tickers)
    result = {}
    for t in ticker_list:
        try:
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
                    info.get("regularMarketPrice")
                    or info.get("previousClose")
                    or info.get("currentPrice")
                )

            clean_p = sf(price)
            if clean_p is not None:
                result[t] = round(float(clean_p), 2)
        except Exception:
            pass
    return result


@router.get("/bulk_sectors", response_model=BulkSectorsResponse, response_model_exclude_unset=True)
def get_bulk_sectors(tickers: TickerList):
    ticker_list = parse_tickers(tickers)
    result = {}
    for t in ticker_list:
        try:
            info = yf.Ticker(t).info
            qt = info.get("quoteType", "EQUITY")
            sector = normalise_sector(info.get("sector")) if qt != "ETF" else None
            result[t] = {"quoteType": qt, "sector": sector}
        except Exception:
            result[t] = {"quoteType": "EQUITY", "sector": None}
    return result
