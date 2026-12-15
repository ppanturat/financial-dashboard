"""Input validation shared by the routers.

Bad input now gets a 422 before any Yahoo request is made, instead of being
passed through to yfinance.
"""

import re
from typing import Annotated

from fastapi import HTTPException, Path, Query

# Yahoo symbols: letters, digits and . - ^ = (BRK-B, BRK.B, ^GSPC, BTC-USD, EURUSD=X, 0700.HK)
TICKER_PATTERN = r"^[A-Za-z0-9.\-\^=]{1,15}$"
_TICKER_RE = re.compile(TICKER_PATTERN)

MAX_BULK_TICKERS = 100

Ticker = Annotated[str, Path(pattern=TICKER_PATTERN, description="Yahoo Finance symbol")]
SearchQuery = Annotated[str, Path(min_length=1, max_length=64)]
TickerList = Annotated[
    str, Query(max_length=2000, description="Comma-separated Yahoo Finance symbols")
]


def parse_tickers(tickers: str) -> list[str]:
    """Split a comma-separated list, upper-case it and keep valid symbols in order.

    Invalid symbols are skipped (they could never return data anyway) so one bad
    entry in a portfolio doesn't fail the whole request.
    """
    result: list[str] = []
    for raw in tickers.split(","):
        t = raw.strip().upper()
        if t and _TICKER_RE.match(t) and t not in result:
            result.append(t)
    if len(result) > MAX_BULK_TICKERS:
        raise HTTPException(
            status_code=422, detail=f"At most {MAX_BULK_TICKERS} tickers per request"
        )
    return result
