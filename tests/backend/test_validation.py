"""Ticker validation, CORS and response models."""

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


# ── validation ──────────────────────────────────────────────────────────────


@pytest.mark.parametrize("ticker", ["AAPL", "brk-b", "BRK.B", "^GSPC", "BTC-USD", "EURUSD=X"])
def test_valid_tickers_are_accepted(client, ticker):
    assert client.get(f"/api/technicals/{ticker}").status_code == 200


@pytest.mark.parametrize("ticker", ["AA$PL", "<script>", "A" * 16, "a b"])
def test_invalid_tickers_get_422_without_calling_yahoo(client, ticker):
    assert client.get(f"/api/data/{ticker}").status_code == 422
    assert CountingTicker.calls == []


def test_bulk_skips_invalid_symbols(client):
    res = client.get("/api/bulk_prices?tickers=AAPL,bad$,VOO")
    assert set(res.json()) == {"AAPL", "VOO"}


def test_bulk_rejects_more_than_100_tickers(client):
    tickers = ",".join(f"T{i}" for i in range(101))
    assert client.get(f"/api/bulk_prices?tickers={tickers}").status_code == 422


def test_search_query_is_sent_as_encoded_param(monkeypatch):
    seen = {}

    def fake_get(url, **kwargs):
        seen["url"], seen["params"] = url, kwargs.get("params")
        return SearchResponse()

    monkeypatch.setattr(index.requests, "get", fake_get)
    TestClient(index.app).get("/api/search/a%26b")
    assert "?" not in seen["url"]
    assert seen["params"]["q"] == "a&b"


def test_search_query_length_is_limited(client):
    assert client.get("/api/search/" + "x" * 65).status_code == 422


# ── CORS ────────────────────────────────────────────────────────────────────


def test_cors_allows_local_dev_origin(client):
    res = client.get("/api/macro", headers={"Origin": "http://localhost:5173"})
    assert res.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_cors_does_not_allow_other_origins(client):
    res = client.get("/api/macro", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in res.headers


# ── response models ─────────────────────────────────────────────────────────


def test_openapi_documents_response_models(client):
    schemas = client.get("/openapi.json").json()["components"]["schemas"]
    assert {"StockDataResponse", "Metrics", "NewsItem", "Dividend"} <= set(schemas)


def test_error_key_only_present_on_errors(client):
    assert "error" not in client.get("/api/news/AAPL").json()
    assert "error" in client.get("/api/news/BROKEN").json()
