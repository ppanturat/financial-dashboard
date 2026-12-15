"""Vercel entrypoint. vercel.json rewrites every /api/* request to this file.

The app itself lives in the `backend/` package at the repo root. This file only
makes that package importable and exposes `app`, so both Vercel and
`uvicorn api.index:app` keep working.
"""

import os
import sys

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

# `requests`, `yf` and `sf` are re-exported so tests can keep patching
# api.index.yf.Ticker / api.index.requests.get and calling api.index.sf.
import requests  # noqa: E402
import yfinance as yf  # noqa: E402

from backend.helpers import sf  # noqa: E402
from backend.main import app  # noqa: E402

__all__ = ["app", "requests", "sf", "yf"]
