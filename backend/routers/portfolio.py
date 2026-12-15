"""Batch endpoints the Portfolio tab uses: prices, dividends and sectors for many tickers."""

from collections.abc import Callable
from typing import Any

import yfinance as yf
from fastapi import APIRouter, Response

from ..cache import FUNDAMENTALS, PRICES, cache_get, cache_set, cdn_header
from ..helpers import normalise_sector, sf
from ..models import BulkPricesResponse, BulkSectorsResponse, DividendsResponse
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
