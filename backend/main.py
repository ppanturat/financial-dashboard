"""Builds the FastAPI app: CORS, yfinance setup and the routers."""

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

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Same registration order as the old single-file api/index.py.
app.include_router(market.router)
app.include_router(stocks.router)
app.include_router(portfolio.router)
app.include_router(news.router)
