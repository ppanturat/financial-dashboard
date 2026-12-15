"""Builds the FastAPI app: CORS, yfinance setup and the routers."""

import os

import yfinance as yf
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routers import market, news, portfolio, stocks

load_dotenv()

# Vercel's serverless filesystem is read-only outside /tmp — yfinance's
# default tz/cookie cache location falls under the user's home dir, which
# fails there and logs a warning (harmless, but noisy) on every cold start.
# Redirect it to /tmp, which is writable in serverless environments.
try:
    yf.set_tz_cache_location("/tmp/py-yfinance")
except Exception:
    pass

app = FastAPI()

# In production the frontend and /api share one origin, so the browser needs no
# CORS at all. CORS only matters for local dev (Vite on :5173 calling uvicorn
# on :8000) or another site calling this API. Extra origins can be allowed with
# ALLOWED_ORIGINS="https://a.example,https://b.example".
_DEV_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
_EXTRA_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_DEV_ORIGINS + _EXTRA_ORIGINS,
    allow_methods=["GET"],
    allow_headers=["*"],
)

# Same registration order as the old single-file api/index.py.
app.include_router(market.router)
app.include_router(stocks.router)
app.include_router(portfolio.router)
app.include_router(news.router)
