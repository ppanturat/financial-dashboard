"""Field mapping and math checks for the quant model inputs, valuation and RSI.

Expected values are worked out by hand in the comments next to each assert.
"""

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api import index
from backend.quant import _build_quant_model_inputs
from backend.routers.market import _calc_rsi

from .fake_yfinance import BALANCE_SHEET, CASHFLOW, FINANCIALS, FakeTicker

Y0, Y1, Y2 = pd.Timestamp("2025-12-31"), pd.Timestamp("2024-12-31"), pd.Timestamp("2023-12-31")


class Stock:
    def __init__(self, bs=BALANCE_SHEET, fin=FINANCIALS, cf=CASHFLOW):
        self.balance_sheet, self.financials, self.cashflow = bs, fin, cf


INFO = {"marketCap": 3.4e12}


def with_third_year(**overrides):
    bs = BALANCE_SHEET.copy()
    bs[Y2] = {"Total Assets": 350e9, **overrides}
    return bs


def test_piotroski_turnover_uses_beginning_of_year_assets():
    _, p, _ = _build_quant_model_inputs(Stock(bs=with_third_year()), INFO)
    # Piotroski (2000): sales_t / total assets at the start of year t
    assert p["total_assets_prior2"] == 350e9
    assert p["asset_turnover"] == pytest.approx(400e9 / 380e9, abs=1e-6)  # 1.052632
    assert p["asset_turnover_prior"] == pytest.approx(380e9 / 350e9, abs=1e-6)  # 1.085714


def test_piotroski_falls_back_to_year_end_assets_with_two_years():
    _, p, _ = _build_quant_model_inputs(Stock(), INFO)
    assert p["total_assets_prior2"] is None
    assert p["asset_turnover"] == pytest.approx(400e9 / 400e9)
    assert p["asset_turnover_prior"] == pytest.approx(380e9 / 380e9)


def test_debt_free_balance_sheet_counts_as_zero_long_term_debt():
    bs = BALANCE_SHEET.drop(index=["Long Term Debt"])
    _, p, b = _build_quant_model_inputs(Stock(bs=bs), INFO)
    # used to drop the whole Piotroski and Beneish model for debt-free firms
    assert p["long_term_debt"] == 0 and p["long_term_debt_prior"] == 0
    assert b["long_term_debt"] == 0


def test_lease_inclusive_long_term_debt_is_preferred():
    bs = BALANCE_SHEET.copy()
    bs.loc["Long Term Debt And Capital Lease Obligation"] = [99e9, 101e9]
    _, p, b = _build_quant_model_inputs(Stock(bs=bs), INFO)
    assert p["long_term_debt"] == 99e9
    assert b["long_term_debt_prior"] == 101e9


def test_beneish_leverage_uses_current_liabilities_plus_long_term_debt():
    _, _, b = _build_quant_model_inputs(Stock(), INFO)
    assert "total_debt" not in b and "securities" not in b
    assert (b["current_liabilities"], b["long_term_debt"]) == (120e9, 90e9)
    assert (b["current_liabilities_prior"], b["long_term_debt_prior"]) == (125e9, 95e9)


def test_continuing_operations_net_income_is_preferred():
    fin = FINANCIALS.copy()
    fin.loc["Net Income Continuous Operations"] = [97e9, 91e9]
    _, p, b = _build_quant_model_inputs(Stock(fin=fin), INFO)
    assert (p["net_income"], p["net_income_prior"]) == (97e9, 91e9)
    assert b["net_income"] == 97e9


def test_trade_receivables_preferred_over_all_receivables():
    bs = BALANCE_SHEET.copy()
    bs.loc["Accounts Receivable"] = [50e9, 48e9]
    _, _, b = _build_quant_model_inputs(Stock(bs=bs), INFO)
    assert (b["net_receivables"], b["net_receivables_prior"]) == (50e9, 48e9)


def test_depreciation_falls_back_when_a_year_is_blank():
    cf = CASHFLOW.copy()
    cf.loc["Depreciation"] = [9e9, np.nan]
    _, _, b = _build_quant_model_inputs(Stock(cf=cf), INFO)
    # "Depreciation" is blank for the prior year, so both years use D&A
    assert (b["depreciation"], b["depreciation_prior"]) == (11e9, 10e9)

    cf.loc["Depreciation"] = [9e9, 8e9]
    _, _, b = _build_quant_model_inputs(Stock(cf=cf), INFO)
    assert (b["depreciation"], b["depreciation_prior"]) == (9e9, 8e9)


def test_gross_ppe_is_not_used_for_beneish():
    bs = BALANCE_SHEET.drop(index=["Net PPE"])
    bs.loc["Gross PPE"] = [90e9, 85e9]
    _, _, b = _build_quant_model_inputs(Stock(bs=bs), INFO)
    assert b is None


# ── /api/data metric mapping ─────────────────────────────────────────────────


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(index.yf, "Ticker", FakeTicker)
    return TestClient(index.app)


def test_debt_to_equity_is_a_ratio_not_a_percentage(client):
    # Yahoo's debtToEquity of 150.2 means 1.502x
    assert client.get("/api/data/AAPL").json()["metrics"]["debt_to_equity"] == 1.5


def test_rd_and_gross_profit_come_from_the_same_annual_statement(client, monkeypatch):
    fin = FINANCIALS.copy()
    fin.loc["Research And Development"] = [30e9, 28e9]
    monkeypatch.setattr(FakeTicker, "financials", fin)
    metrics = client.get("/api/data/AAPL").json()["metrics"]
    # yfinance's info has no R&D key, so this was always null before
    assert metrics["research_development"] == 30e9
    assert metrics["gross_profit"] == 180e9


# ── /api/valuation ───────────────────────────────────────────────────────────


def test_valuation_prices_each_ttm_window_at_its_last_quarter(client, monkeypatch):
    quarters = pd.to_datetime(
        ["2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31", "2026-03-31", "2026-06-30"]
    )
    eps = [1.0, 1.0, 1.0, 1.0, 2.0, 2.0]
    # yfinance order: newest quarter first, plus a blank older quarter
    cols = list(reversed(quarters)) + [pd.Timestamp("2024-12-31")]
    vals = list(reversed(eps)) + [np.nan]
    q_income = pd.DataFrame([vals], index=["Diluted EPS"], columns=cols)

    def history(self, period="1mo", interval="1d"):
        idx = pd.date_range("2024-01-01", "2026-12-14", freq="B", tz="America/New_York")
        return pd.DataFrame({"Close": [100.0] * len(idx)}, index=idx)

    monkeypatch.setattr(FakeTicker, "quarterly_income_stmt", q_income)
    monkeypatch.setattr(FakeTicker, "history", history)
    body = client.get("/api/valuation/AAPL").json()
    # TTM EPS windows ending 2025-12-31, 2026-03-31, 2026-06-30: 4, 5, 6
    # -> P/E 25, 20, 16.67 at a flat $100 -> median 20. The blank 2024-12-31
    # quarter must not produce a 3-quarter "TTM" window.
    assert body["historical_median_pe"] == 20.0
    assert body["history_points"] == 3
    # like with like: today's $100 / latest TTM EPS 6 = 16.67 trailing P/E
    # (not the 28.5 forward P/E) -> (16.67 - 20) / 20 = -16.7% -> Fair Value
    assert body["current_pe"] == 16.67
    assert body["discount_pct"] == pytest.approx(-1 / 6, abs=1e-4)
    assert body["valuation_flag"] == "Fair Value"


def test_valuation_gives_no_verdict_from_a_single_past_quarter(client, monkeypatch):
    quarters = pd.to_datetime(["2025-09-30", "2025-12-31", "2026-03-31", "2026-06-30"])
    q_income = pd.DataFrame([[1.0, 1.0, 1.0, 1.0]], index=["Diluted EPS"], columns=quarters)
    monkeypatch.setattr(FakeTicker, "quarterly_income_stmt", q_income)
    body = client.get("/api/valuation/AAPL").json()
    # one TTM window -> one past P/E: not a median, so no badge
    assert body["history_points"] == 1
    assert body["historical_median_pe"] is None
    assert body["valuation_flag"] is None


# ── /api/history (portfolio growth chart) ────────────────────────────────────


def test_history_returns_closes_per_ticker_oldest_first(client):
    body = client.get("/api/history?tickers=aapl,BROKEN&range=1M").json()
    assert list(body) == ["AAPL"]  # BROKEN has no history and is left out
    points = body["AAPL"]
    assert len(points) == 21
    assert points[0]["t"] < points[-1]["t"]
    assert {"t", "c"} <= set(points[0])


def test_history_rejects_an_unknown_range(client):
    assert client.get("/api/history?tickers=AAPL&range=5Y").status_code == 422


# ── Fear & Greed RSI ─────────────────────────────────────────────────────────


def test_rsi_is_100_when_there_are_no_down_days():
    assert _calc_rsi(pd.Series(np.arange(1.0, 40.0))) == 100.0


def test_rsi_needs_period_plus_one_closes():
    assert _calc_rsi(pd.Series(np.arange(1.0, 15.0))) is None


def test_rsi_matches_wilder_on_a_hand_computed_series():
    # 15 closes alternating +2 / -1 from 100: 7 gains of 2, 7 losses of 1.
    closes = [100.0]
    for i in range(14):
        closes.append(closes[-1] + (2 if i % 2 == 0 else -1))
    rsi = _calc_rsi(pd.Series(closes))
    # with adjust=False the EWM is seeded with the first diff and then
    # smoothed with alpha = 1/14; compute that recursion directly
    a = 1 / 14
    g = lo = None
    for d in np.diff(closes):
        gain, loss = max(d, 0), max(-d, 0)
        g = gain if g is None else g + a * (gain - g)
        lo = loss if lo is None else lo + a * (loss - lo)
    assert rsi == pytest.approx(100 - 100 / (1 + g / lo), abs=0.01)


# ── Yahoo statement layout changes ───────────────────────────────────────────


def test_operating_revenue_is_used_when_total_revenue_is_missing():
    # Yahoo's annual income statements dropped "Total Revenue" (Dec 2026),
    # which made all three quant models disappear from the Market page
    fin = FINANCIALS.rename(index={"Total Revenue": "Operating Revenue"})
    a, p, b = _build_quant_model_inputs(Stock(fin=fin), INFO)
    assert a["total_revenue"] == 400e9
    assert p["gross_margin"] == pytest.approx(180e9 / 400e9)
    assert (b["sales"], b["sales_prior"]) == (400e9, 380e9)


def test_total_revenue_is_preferred_when_both_are_present():
    fin = FINANCIALS.copy()
    fin.loc["Operating Revenue"] = [390e9, 370e9]
    a, _, b = _build_quant_model_inputs(Stock(fin=fin), INFO)
    assert a["total_revenue"] == 400e9
    assert b["sales_prior"] == 380e9
