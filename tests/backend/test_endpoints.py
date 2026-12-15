"""API endpoint tests with yfinance and Yahoo search mocked.

Each endpoint's response for the fake data is compared against a JSON
snapshot in tests/backend/snapshots/. Refactors (router split, caching, Pydantic
models) must keep these snapshots unchanged. To intentionally update them:

    UPDATE_SNAPSHOTS=1 pytest tests/backend
"""

import json
import os
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api import index

from .fake_yfinance import FakeTicker

SNAPSHOTS = Path(__file__).parent / "snapshots"


class FakeResponse:
    def json(self):
        return {
            "quotes": [
                {"symbol": "AAPL", "quoteType": "EQUITY", "shortname": "Apple"},
                {"symbol": "VOO", "quoteType": "ETF", "shortname": "Vanguard S&P 500"},
                {"symbol": "AAPL250117C", "quoteType": "OPTION"},
            ]
        }


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(index.yf, "Ticker", FakeTicker)
    monkeypatch.setattr(index.requests, "get", lambda *a, **k: FakeResponse())
    return TestClient(index.app)


def check_snapshot(name, data):
    path = SNAPSHOTS / f"{name}.json"
    text = json.dumps(data, indent=2, sort_keys=True) + "\n"
    if os.environ.get("UPDATE_SNAPSHOTS") or not path.exists():
        path.write_text(text)
    assert json.loads(path.read_text()) == json.loads(text), f"snapshot {name} changed"


SNAPSHOT_CASES = [
    ("search", "/api/search/app"),
    ("data_equity_1m", "/api/data/AAPL"),
    ("data_equity_1w", "/api/data/AAPL?timeframe=1W"),
    ("data_etf", "/api/data/VOO?timeframe=1Y"),
    ("data_broken", "/api/data/BROKEN"),
    ("dividends", "/api/dividends?tickers=aapl,%20voo,,BROKEN"),
    ("bulk_prices", "/api/bulk_prices?tickers=AAPL,VOO,BROKEN"),
    ("bulk_sectors", "/api/bulk_sectors?tickers=AAPL,VOO,BROKEN"),
    ("earnings", "/api/earnings?tickers=AAPL,VOO,BROKEN"),
    ("history", "/api/history?tickers=AAPL,NVDA,BROKEN&range=1M"),
    ("etf_holdings", "/api/etf-holdings/VOO"),
    ("etf_holdings_broken", "/api/etf-holdings/BROKEN"),
    ("technicals", "/api/technicals/AAPL"),
    ("technicals_broken", "/api/technicals/BROKEN"),
    ("financials", "/api/financials/aapl"),
    ("financials_broken", "/api/financials/BROKEN"),
    ("macro", "/api/macro"),
    ("news", "/api/news/aapl"),
    ("news_broken", "/api/news/BROKEN"),
    ("market_news", "/api/market-news"),
    ("valuation", "/api/valuation/aapl"),
    ("valuation_broken", "/api/valuation/BROKEN"),
]


@pytest.mark.parametrize("name,url", SNAPSHOT_CASES, ids=[c[0] for c in SNAPSHOT_CASES])
def test_endpoint_snapshot(client, name, url):
    res = client.get(url)
    assert res.status_code == 200
    check_snapshot(name, res.json())


def test_search_keeps_only_equities_and_etfs(client):
    results = client.get("/api/search/app").json()["results"]
    assert [r["symbol"] for r in results] == ["AAPL", "VOO"]


def test_search_returns_empty_on_upstream_error(client, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("down")

    monkeypatch.setattr(index.requests, "get", boom)
    assert client.get("/api/search/app").json() == {"results": []}


def test_equity_data_has_metrics_and_quant_inputs(client):
    body = client.get("/api/data/AAPL").json()
    assert body["quoteType"] == "EQUITY"
    assert body["sector"] == "tech"
    assert len(body["chart"]) == 21
    assert body["metrics"]["war_chest_ratio"] == 0.6
    assert body["metrics"]["forward_pe"] == 28.5
    for key in ("altman_inputs", "piotroski_inputs", "beneish_inputs"):
        assert body[key] is not None, key


def test_etf_data_has_no_metrics(client):
    body = client.get("/api/data/VOO").json()
    assert body["quoteType"] == "ETF"
    assert body["metrics"] is None
    assert body["altman_inputs"] is None


def test_broken_ticker_falls_back_safely(client):
    body = client.get("/api/data/BROKEN").json()
    assert body["chart"] == []
    assert body["description"] == "Data temporarily unavailable."


def test_bulk_prices_skips_failures(client):
    assert client.get("/api/bulk_prices?tickers=AAPL,BROKEN").json() == {"AAPL": 231.25}


def test_earnings_picks_next_upcoming_date(client):
    assert client.get("/api/earnings?tickers=AAPL,VOO").json() == {
        "AAPL": {"date": "2099-01-28"},
        "VOO": {"date": None},
    }


def test_etf_holdings_sorted_by_weight(client):
    tickers = [h["ticker"] for h in client.get("/api/etf-holdings/VOO").json()]
    assert tickers == ["BBB", "CCC", "AAA"]


def test_technicals_returns_a_year_for_rsi_warmup(client):
    body = client.get("/api/technicals/AAPL").json()
    assert len(body["closes"]) == len(body["volumes"]) == len(body["dates"]) == 250


def test_news_is_cleaned_and_filtered(client):
    news = client.get("/api/news/AAPL").json()["news"]
    assert [n["title"] for n in news] == ["Widgets & gadgets rally", "Older style item"]
    assert news[0]["summary"] == "Shares rose."
    assert news[0]["source"] == "Wire"


def test_market_news_dedupes_across_tickers(client):
    news = client.get("/api/market-news").json()["news"]
    assert len(news) == 2


def test_sf_handles_bad_values():
    assert index.sf(None) is None
    assert index.sf(float("nan")) is None
    assert index.sf(float("inf")) is None
    assert index.sf("abc") is None
    assert index.sf(1.234567, 2) == 1.23


def test_equity_without_market_cap_has_no_altman_inputs(client, monkeypatch):
    original = FakeTicker.info.fget

    def info_without_mcap(self):
        data = original(self)
        data.pop("marketCap", None)
        return data

    monkeypatch.setattr(FakeTicker, "info", property(info_without_mcap))
    body = client.get("/api/data/AAPL").json()
    assert body["altman_inputs"] is None
    assert body["piotroski_inputs"] is not None


def test_valuation_handles_tz_aware_price_history(client):
    """Regression: yfinance prices are tz-aware, statements tz-naive; this used to error."""
    body = client.get("/api/valuation/AAPL").json()
    assert "error" not in body
    assert body["historical_median_pe"] is not None
    assert body["valuation_flag"] in {"Deep Discount", "Fair Value", "Heavy Premium"}


def test_all_timeframe_requests_max_history_in_weekly_bars(client, monkeypatch):
    calls = []
    original = FakeTicker.history

    def spy(self, period="1mo", interval="1d"):
        calls.append((period, interval))
        return original(self, period=period, interval=interval)

    monkeypatch.setattr(FakeTicker, "history", spy)
    res = client.get("/api/data/AAPL?timeframe=ALL")
    assert res.status_code == 200
    assert res.json()["chart"]
    assert ("max", "1wk") in calls


def test_technicals_leave_out_todays_bar_until_the_close():
    from datetime import datetime

    from backend.routers.stocks import NEW_YORK, _drop_in_progress_bar

    idx = pd.date_range("2026-12-11", periods=3, freq="B", tz=NEW_YORK)  # Fri, Mon, Tue
    hist = pd.DataFrame({"Close": [1.0, 2.0, 3.0], "Volume": [10, 20, 5]}, index=idx)
    during = datetime(2026, 12, 15, 11, 0, tzinfo=NEW_YORK)
    after = datetime(2026, 12, 15, 16, 5, tzinfo=NEW_YORK)
    next_morning = datetime(2026, 12, 16, 9, 0, tzinfo=NEW_YORK)
    assert len(_drop_in_progress_bar(hist, during)) == 2
    assert len(_drop_in_progress_bar(hist, after)) == 3
    assert len(_drop_in_progress_bar(hist, next_morning)) == 3
    assert _drop_in_progress_bar(hist.iloc[:0], during).empty
