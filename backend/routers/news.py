"""News endpoints: per-stock news and the market-wide News Feed."""

import html
import re

import yfinance as yf
from bs4 import BeautifulSoup
from fastapi import APIRouter

from ..cache import NEWS, cached
from ..models import MarketNewsResponse, StockNewsResponse
from ..validation import Ticker

router = APIRouter(prefix="/api")


# ── Helper: parse news items from yfinance ───────────────────────────────────
def _clean_text(raw: str) -> str:
    """strips HTML tags/entities from yahoo's raw title/summary text and collapses whitespace"""
    if not raw:
        return ""
    text = BeautifulSoup(raw, "html.parser").get_text(separator=" ")
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def _parse_news(raw_news: list) -> list:
    """
    yfinance news items are dicts. structure varies by version but typically:
      { "title": str, "publisher": str, "link": str, "providerPublishTime": int,
        "type": str, "thumbnail": {...}, "relatedTickers": [...] }
    """
    items = []
    for n in raw_news or []:
        if not isinstance(n, dict):
            continue
        content = n.get("content", n)
        title = content.get("title") or n.get("title", "")
        if not title:
            continue

        provider = (
            content.get("provider", {}).get("displayName")
            or content.get("publisher")
            or n.get("publisher")
            or ""
        )

        pub_time = content.get("pubDate") or n.get("providerPublishTime")

        url = (
            content.get("canonicalUrl", {}).get("url")
            or content.get("clickThroughUrl", {}).get("url")
            or n.get("link")
            or ""
        )

        summary = (
            content.get("summary")
            or content.get("description")
            or n.get("summary")
            or n.get("snippet")
            or ""
        )

        items.append(
            {
                "title": _clean_text(title),
                "source": provider,
                "publishedAt": pub_time,
                "url": url,
                "summary": _clean_text(summary),
            }
        )

    return items[:15]


# ── Stock-specific news ──────────────────────────────────────────────────────


@router.get("/news/{ticker}", response_model=StockNewsResponse, response_model_exclude_unset=True)
@cached(NEWS, ok=lambda r: "error" not in r)
def get_stock_news(ticker: Ticker):
    try:
        stock = yf.Ticker(ticker)
        raw = stock.news or []
        return {"ticker": ticker.upper(), "news": _parse_news(raw)}
    except Exception as e:
        return {"ticker": ticker.upper(), "news": [], "error": str(e)}


# ── Global / market-wide news ────────────────────────────────────────────────


@router.get("/market-news", response_model=MarketNewsResponse, response_model_exclude_unset=True)
@cached(NEWS, ok=lambda r: bool(r["news"]))
def get_market_news():
    MACRO_TICKERS = ["^GSPC", "^DJI", "^IXIC", "VOO", "SPY", "TLT", "GLD", "BTC-USD"]

    seen_titles: set[str] = set()
    all_news: list[dict] = []

    for tkr in MACRO_TICKERS:
        try:
            raw = yf.Ticker(tkr).news or []
            for item in _parse_news(raw):
                key = item["title"].lower().strip()
                if key and key not in seen_titles:
                    seen_titles.add(key)
                    all_news.append(item)
        except Exception:
            continue

    def sort_key(item):
        pt = item.get("publishedAt")
        if isinstance(pt, (int, float)):
            return pt
        if isinstance(pt, str):
            try:
                import dateutil.parser

                return dateutil.parser.parse(pt).timestamp()
            except Exception:
                return 0
        return 0

    all_news.sort(key=sort_key, reverse=True)

    return {"news": all_news[:30]}
