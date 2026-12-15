"""Market-wide endpoints: ticker search and the Fear & Greed macro gauge."""

import pandas as pd
import requests
import yfinance as yf
from fastapi import APIRouter

from ..cache import PRICES, SEARCH, cached
from ..helpers import sf
from ..models import MacroResponse, SearchResponse
from ..validation import SearchQuery

router = APIRouter(prefix="/api")


@router.get("/search/{query}", response_model=SearchResponse, response_model_exclude_unset=True)
@cached(SEARCH, ok=lambda r: bool(r["results"]))
def search_ticker(query: SearchQuery):
    url = "https://query2.finance.yahoo.com/v1/finance/search"
    params = {"q": query, "quotesCount": 8}
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
    try:
        res = requests.get(url, params=params, headers=headers, timeout=5)
        return {
            "results": [
                q for q in res.json().get("quotes", []) if q.get("quoteType") in ["EQUITY", "ETF"]
            ]
        }
    except Exception:
        return {"results": []}


# ── Macro data (VOO 200-DMA + RSI) ──────────────────────────────────────────


def _calc_rsi(closes: pd.Series, period: int = 14) -> float | None:
    if len(closes) < period + 1:
        return None
    delta = closes.diff().dropna()
    gain = delta.clip(lower=0)
    loss = (-delta).clip(lower=0)
    avg_gain = gain.ewm(alpha=1 / period, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1 / period, adjust=False).mean()
    last_gain, last_loss = float(avg_gain.iloc[-1]), float(avg_loss.iloc[-1])
    if last_loss == 0:
        # no down days in the smoothing window: RSI is 100 by definition
        # (it used to come out as None and silently count as neutral)
        return 100.0 if last_gain > 0 else 50.0
    rsi = 100 - (100 / (1 + last_gain / last_loss))
    return sf(rsi, 2)


@router.get("/macro", response_model=MacroResponse, response_model_exclude_unset=True)
@cached(PRICES, ok=lambda r: "error" not in r)
def get_macro_data():
    try:
        voo = yf.Ticker("VOO")
        hist = voo.history(period="1y", interval="1d")

        if hist.empty:
            return {"error": "No VOO data available"}

        closes = hist["Close"]
        current = float(closes.iloc[-1])
        dma200 = float(closes.tail(200).mean()) if len(closes) >= 200 else float(closes.mean())
        deviation = (current - dma200) / dma200
        rsi = _calc_rsi(closes)

        dma_component = 50 + (deviation / 0.15) * 50
        dma_component = max(0, min(100, dma_component))

        rsi_component = ((rsi - 30) / 40) * 100 if rsi is not None else 50
        rsi_component = max(0, min(100, rsi_component))

        score = round((dma_component * 0.6) + (rsi_component * 0.4))

        if deviation > 0.15 or (rsi is not None and rsi > 75):
            label = "Extreme Greed"
            severity = "danger"
        elif deviation < -0.15 or (rsi is not None and rsi < 30):
            label = "Extreme Fear"
            severity = "opportunity"
        elif score >= 65:
            label = "Greed"
            severity = "warning"
        elif score >= 50:
            label = "Neutral-Bullish"
            severity = "neutral-bullish"
        elif score >= 35:
            label = "Neutral-Bearish"
            severity = "neutral-bearish"
        else:
            label = "Fear"
            severity = "caution"

        return {
            "ticker": "VOO",
            "current_price": sf(current, 2),
            "dma200": sf(dma200, 2),
            "dma_deviation": sf(deviation, 4),
            "rsi14": rsi,
            "fear_greed_score": score,
            "label": label,
            "severity": severity,
        }
    except Exception as e:
        return {"error": str(e)}
