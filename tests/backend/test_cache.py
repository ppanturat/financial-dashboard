"""In-memory cache and CDN Cache-Control headers."""

import pytest
from fastapi.testclient import TestClient

from api import index

from .fake_yfinance import FakeTicker


class CountingTicker(FakeTicker):
    """FakeTicker that records which symbols were fetched."""

    calls: list[str] = []

    def __init__(self, ticker):
        CountingTicker.calls.append(ticker.upper())
        super().__init__(ticker)


class SearchResponse:
    def json(self):
        return {"quotes": [{"symbol": "AAPL", "quoteType": "EQUITY"}]}


@pytest.fixture
def client(monkeypatch):
    CountingTicker.calls = []
    monkeypatch.setattr(index.yf, "Ticker", CountingTicker)
    monkeypatch.setattr(index.requests, "get", lambda *a, **k: SearchResponse())
    return TestClient(index.app)


# ── cache ───────────────────────────────────────────────────────────────────


def test_second_request_is_served_from_memory(client):
    first = client.get("/api/financials/AAPL")
    calls = len(CountingTicker.calls)
    second = client.get("/api/financials/AAPL")
    assert second.json() == first.json()
    assert len(CountingTicker.calls) == calls


def test_good_responses_get_cdn_cache_header(client):
    assert "s-maxage=60," in client.get("/api/data/AAPL").headers["cache-control"]
    assert "s-maxage=21600," in client.get("/api/financials/AAPL").headers["cache-control"]


def test_errors_are_not_cached(client):
    for _ in range(2):
        res = client.get("/api/data/BROKEN")
        assert "s-maxage" not in res.headers.get("cache-control", "")
    assert CountingTicker.calls.count("BROKEN") == 2


def test_bulk_caches_each_ticker(client):
    client.get("/api/bulk_prices?tickers=AAPL")
    CountingTicker.calls = []
    res = client.get("/api/bulk_prices?tickers=AAPL,VOO")
    assert set(res.json()) == {"AAPL", "VOO"}
    assert CountingTicker.calls == ["VOO"]
    assert "s-maxage=60," in res.headers["cache-control"]


def test_bulk_with_a_failure_is_not_cdn_cached(client):
    res = client.get("/api/bulk_sectors?tickers=AAPL,BROKEN")
    assert res.json()["BROKEN"] == {"quoteType": "EQUITY", "sector": None}
    assert "s-maxage" not in res.headers.get("cache-control", "")
