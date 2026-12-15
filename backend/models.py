"""Pydantic response models for every endpoint.

They document the JSON the frontend gets and show up in /docs. Routes use
`response_model_exclude_unset=True`, so a key the handler didn't return (for
example `error` on a successful call) stays out of the JSON, exactly as before.
`extra="allow"` means a field added to a handler but not here is still sent,
never silently dropped.
"""

from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class _Model(BaseModel):
    model_config = ConfigDict(extra="allow")


Number = int | float


# ── market ───────────────────────────────────────────────────────────────────


class SearchResponse(_Model):
    # raw Yahoo quote objects, filtered to EQUITY and ETF
    results: list[dict[str, Any]]


class MacroResponse(_Model):
    ticker: str | None = None
    current_price: float | None = None
    dma200: float | None = None
    dma_deviation: float | None = None
    rsi14: float | None = None
    fear_greed_score: int | None = None
    label: str | None = None
    severity: str | None = None
    error: str | None = None


# ── stocks ───────────────────────────────────────────────────────────────────


class ChartPoint(_Model):
    timestamp: str
    price: float


class Metrics(_Model):
    war_chest_ratio: float | None = None
    fcf: float | None = None
    gross_margin: float | None = None
    operating_margin: float | None = None
    net_margin: float | None = None
    forward_pe: float | None = None
    trailing_pe: float | None = None
    ps_ratio: float | None = None
    pb_ratio: float | None = None
    revenue_yoy: float | None = None
    earnings_yoy: float | None = None
    debt_to_equity: float | None = None
    current_ratio: float | None = None
    roe: float | None = None
    roa: float | None = None
    short_ratio: float | None = None
    insider_pct: float | None = None
    institution_pct: float | None = None
    total_cash: float | None = None
    total_debt: float | None = None
    revenue: float | None = None
    research_development: float | None = None
    gross_profit: float | None = None


# Altman / Piotroski / Beneish inputs: field name -> value, or the whole object
# is null. See backend/quant.py for the exact keys.
QuantInputs = dict[str, float | None]


class StockDataResponse(_Model):
    quoteType: str | None = None
    sector: str | None = None
    chart: list[ChartPoint]
    metrics: Metrics | None = None
    description: str | None = None
    altman_inputs: QuantInputs | None = None
    piotroski_inputs: QuantInputs | None = None
    beneish_inputs: QuantInputs | None = None


class EtfHolding(_Model):
    ticker: str
    weight: float
    name: str | None = None


class TechnicalsResponse(_Model):
    dates: list[str]
    closes: list[float | None]
    volumes: list[int]


# period date -> line item -> value; an empty statement is sent as []
Statement = dict[str, dict[str, Number | None]] | list[Any]


class FinancialsResponse(_Model):
    ticker: str
    forward_pe: float | None = None
    trailing_pe: float | None = None
    income_stmt: Statement | None = None
    balance_sheet: Statement | None = None
    cash_flow: Statement | None = None
    error: str | None = None


class ValuationResponse(_Model):
    ticker: str
    current_forward_pe: float | None = None
    # today's price / latest TTM EPS: what the badge compares with the median
    current_pe: float | None = None
    # past quarter-end trailing P/Es behind the median (needs >= 2 for a verdict)
    history_points: int | None = None
    historical_median_pe: float | None = None
    discount_pct: float | None = None
    valuation_flag: str | None = None
    error: str | None = None


# ── portfolio ────────────────────────────────────────────────────────────────


class Dividend(_Model):
    dps: float
    # `yield` is a Python keyword: the attribute is yield_, the JSON key stays "yield"
    yield_: float = Field(alias="yield")


class SectorInfo(_Model):
    quoteType: str
    sector: str | None = None


DividendsResponse = dict[str, Dividend]
BulkPricesResponse = dict[str, float]
BulkSectorsResponse = dict[str, SectorInfo]


class Earnings(_Model):
    date: str | None = Field(
        None, description="Next earnings date (YYYY-MM-DD), or null if none is scheduled"
    )


EarningsResponse = dict[str, Earnings]


class HistoryPoint(_Model):
    t: str  # ISO timestamp
    c: float  # close


HistoryResponse = dict[str, list[HistoryPoint]]


# ── news ─────────────────────────────────────────────────────────────────────


class NewsItem(_Model):
    title: str
    source: str | None = None
    # ISO string from newer yfinance, unix seconds from older versions
    publishedAt: str | Number | None = None
    url: str | None = None
    summary: str | None = None


class StockNewsResponse(_Model):
    ticker: str
    news: list[NewsItem]
    error: str | None = None


class MarketNewsResponse(_Model):
    news: list[NewsItem]
