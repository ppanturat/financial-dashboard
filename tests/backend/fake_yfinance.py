from datetime import date

"""deterministic stand-in for yfinance.Ticker, so API tests never hit the network."""

import numpy as np
import pandas as pd

# yfinance returns tz-aware price history, statements are tz-naive
DAILY = pd.date_range("2026-01-02", periods=260, freq="B", tz="America/New_York")
CLOSES = np.round(100 + np.linspace(0, 30, len(DAILY)) + 5 * np.sin(np.arange(len(DAILY)) / 7), 4)
VOLUMES = (1_000_000 + (np.arange(len(DAILY)) % 10) * 10_000).astype(int)

PERIODS = [pd.Timestamp("2025-12-31"), pd.Timestamp("2024-12-31")]

BALANCE_SHEET = pd.DataFrame(
    {
        PERIODS[0]: {
            "Total Assets": 400e9,
            "Total Liabilities Net Minority Interest": 250e9,
            "Retained Earnings": 80e9,
            "Current Assets": 150e9,
            "Current Liabilities": 120e9,
            "Long Term Debt": 90e9,
            "Share Issued": 15e9,
            "Receivables": 60e9,
            "Net PPE": 45e9,
            "Other Short Term Investments": 30e9,
            "Total Debt": 100e9,
        },
        PERIODS[1]: {
            "Total Assets": 380e9,
            "Total Liabilities Net Minority Interest": 260e9,
            "Retained Earnings": 70e9,
            "Current Assets": 140e9,
            "Current Liabilities": 125e9,
            "Long Term Debt": 95e9,
            "Share Issued": 15.5e9,
            "Receivables": 55e9,
            "Net PPE": 42e9,
            "Other Short Term Investments": 28e9,
            "Total Debt": 105e9,
        },
    }
)

FINANCIALS = pd.DataFrame(
    {
        PERIODS[0]: {
            "EBIT": 120e9,
            "Total Revenue": 400e9,
            "Net Income": 95e9,
            "Gross Profit": 180e9,
            "Cost Of Revenue": 220e9,
            "Selling General And Administration": 25e9,
            "Basic Average Shares": 15e9,
        },
        PERIODS[1]: {
            "EBIT": 110e9,
            "Total Revenue": 380e9,
            "Net Income": 90e9,
            "Gross Profit": 165e9,
            "Cost Of Revenue": 215e9,
            "Selling General And Administration": 24e9,
            "Basic Average Shares": 15.5e9,
        },
    }
)

CASHFLOW = pd.DataFrame(
    {
        PERIODS[0]: {"Operating Cash Flow": 110e9, "Depreciation And Amortization": 11e9},
        PERIODS[1]: {"Operating Cash Flow": 105e9, "Depreciation And Amortization": 10e9},
    }
)

QUARTERS = pd.date_range("2023-03-31", periods=12, freq="QE")
QUARTERLY_INCOME = pd.DataFrame(
    {q: {"Diluted EPS": 1.5 + 0.05 * i} for i, q in enumerate(reversed(QUARTERS))}
)

EQUITY_INFO = {
    "quoteType": "EQUITY",
    "sector": "Technology",
    "longBusinessSummary": "Makes widgets.",
    "totalCash": 60e9,
    "totalDebt": 100e9,
    "freeCashflow": 95e9,
    "grossMargins": 0.45,
    "operatingMargins": 0.3,
    "profitMargins": 0.24,
    "forwardPE": 28.5,
    "trailingPE": 31.2,
    "priceToSalesTrailing12Months": 8.1,
    "priceToBook": 45.3,
    "revenueGrowth": 0.06,
    "earningsGrowth": 0.1,
    "debtToEquity": 150.2,
    "currentRatio": 1.25,
    "returnOnEquity": 1.5,
    "returnOnAssets": 0.22,
    "shortRatio": 1.4,
    "heldPercentInsiders": 0.02,
    "heldPercentInstitutions": 0.61,
    "totalRevenue": 400e9,
    "marketCap": 3.4e12,
    "grossProfits": 180e9,
    "dividendRate": 1.04,
    "dividendYield": 0.0045,
    "regularMarketPrice": 230.5,
}

ETF_INFO = {
    "quoteType": "ETF",
    "longBusinessSummary": "Tracks an index.",
    "trailingAnnualDividendRate": 6.5,
    "dividendYield": 0.012,
}

NEWS = [
    {
        "content": {
            "title": "Widgets &amp; <b>gadgets</b> rally",
            "provider": {"displayName": "Wire"},
            "pubDate": "2026-12-14T10:00:00Z",
            "canonicalUrl": {"url": "https://example.com/a"},
            "summary": "<p>Shares   rose.</p>",
        }
    },
    {
        "title": "Older style item",
        "publisher": "Desk",
        "providerPublishTime": 1765000000,
        "link": "https://example.com/b",
    },
    {"content": {"title": ""}},
    "not a dict",
]


class FakeFundsData:
    top_holdings = pd.DataFrame(
        {"Name": ["Alpha", "Beta", "Gamma"], "Holding Percent": [0.05, 0.12, 0.08]},
        index=["AAA", "BBB", "CCC"],
    )


class FakeTicker:
    def __init__(self, ticker):
        self.ticker = ticker.upper()
        if self.ticker == "BROKEN":
            raise RuntimeError("upstream error")
        self.is_etf = self.ticker in {"VOO", "SPY", "QQQ"}

    @property
    def info(self):
        return dict(ETF_INFO if self.is_etf else EQUITY_INFO)

    @property
    def fast_info(self):
        return {"last_price": 231.25}

    @property
    def calendar(self):
        if self.is_etf:
            return {}
        return {"Earnings Date": [date(2099, 1, 28), date(2020, 1, 30)]}

    @property
    def news(self):
        return [dict(n) if isinstance(n, dict) else n for n in NEWS]

    @property
    def funds_data(self):
        return FakeFundsData()

    balance_sheet = BALANCE_SHEET
    financials = FINANCIALS
    income_stmt = FINANCIALS
    cashflow = CASHFLOW
    quarterly_income_stmt = QUARTERLY_INCOME

    def history(self, period="1mo", interval="1d"):
        if period == "3y":
            idx = pd.date_range("2023-01-02", "2026-12-14", freq="B", tz="America/New_York")
            return pd.DataFrame({"Close": np.linspace(150, 230, len(idx))}, index=idx)
        days = {"2d": 2, "5d": 5, "1mo": 21, "4mo": 84, "6mo": 126, "1y": 252}.get(period, 21)
        return pd.DataFrame(
            {"Close": CLOSES[-days:], "Volume": VOLUMES[-days:]}, index=DAILY[-days:]
        )
