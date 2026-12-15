# API Reference

The FastAPI backend (`backend/`, served through `api/index.py`). All endpoints are `GET`, all params are query/path params (no request bodies anywhere), and every response is JSON. Base path: `/api` in production, `http://localhost:8000/api` in local dev — see `src/lib/api.ts`.

Every response has a Pydantic model in `backend/models.py`, so the full schemas are at `/docs` (Swagger UI) when running locally.

**Validation:** `{ticker}` path params must look like a Yahoo symbol (letters, digits and `. - ^ =`, up to 15 characters, e.g. `BRK-B`, `^GSPC`, `EURUSD=X`); anything else gets a `422` before Yahoo is called. `{query}` for search is 1–64 characters. The bulk endpoints' `tickers` list skips invalid symbols and allows at most 100 tickers (`422` above that).

**CORS:** production needs none (frontend and `/api` share one origin). Allowed cross-origin callers are the Vite dev/preview servers (`localhost`/`127.0.0.1` on ports 5173 and 4173) plus anything in the `ALLOWED_ORIGINS` env var (comma-separated), GET only.

**Caching** (`backend/cache.py`): good responses get `Cache-Control: public, max-age=0, s-maxage=N, stale-while-revalidate=M`, so Vercel's CDN serves repeats without running Python (the browser still revalidates, so a new deploy shows up at once). Each function instance also keeps an in-memory TTL cache; the bulk endpoints cache per ticker. Error and fallback responses are never cached.

| Endpoints | Fresh for | Stale allowed |
|---|---|---|
| `/data`, `/bulk_prices`, `/macro`, `/history` (1D, 1W) | 60 s | 5 min |
| `/news`, `/market-news` | 10 min | 30 min |
| `/technicals`, `/history` (1M+) | 15 min | 1 h |
| `/financials`, `/valuation`, `/etf-holdings`, `/dividends`, `/bulk_sectors` | 6 h | 24 h |
| `/search` | 24 h | 24 h |

There's no authentication on this backend — it never touches user data, only public market data. User-scoped data (portfolios, follows, etc.) goes through Supabase directly, not through this API.

## Ticker & market data

### `GET /api/search/{query}`
Ticker autocomplete search. Proxies Yahoo's own search endpoint, filtered to `EQUITY` and `ETF` quote types only.
→ `{ results: [{ symbol, shortname, longname, quoteType, ... }] }`

### `GET /api/data/{ticker}?timeframe=1M`
The main Market View payload: price chart, key metrics, ETF holdings (if applicable), company description. `timeframe` is one of `1W`/`1M`/`6M`/`1Y`.
→ `{ quoteType, chart: [{timestamp, price}], metrics: {...}, description, ... }`

### `GET /api/technicals/{ticker}`
Last 50 trading days of close price + volume, oldest first. Used exclusively by the frontend's Technical Trigger Module (`evaluateTechnicalSignal` in `src/features/market/assessmentEngine.ts`) to compute RSI/SMA/volume signals client-side.
→ `{ dates: [...], closes: [...], volumes: [...] }`

### `GET /api/financials/{ticker}`
Income statement / balance sheet / cash flow summary.

### `GET /api/valuation/{ticker}`
Valuation context (used by `ValuationBadge`).

### `GET /api/etf-holdings/{ticker}`
Top holdings breakdown for ETF tickers.

## Bulk lookups

### `GET /api/dividends?tickers=AAPL,MSFT`
Dividend per share + yield for a comma-separated list of tickers. Individual failures degrade to `{dps: 0, yield: 0}` per-ticker rather than failing the whole request.

### `GET /api/bulk_prices?tickers=AAPL,MSFT`
Live prices for multiple tickers in one call — used by Portfolio View and the Network feed so N holdings don't mean N separate requests.

### `GET /api/bulk_sectors?tickers=AAPL,MSFT`
Sector lookup for multiple tickers at once.

### `GET /api/history?tickers=AAPL,MSFT&range=1M`
Closing prices per ticker, oldest first, for the portfolio growth chart. `range` is `1D`, `1W`, `1M`, `3M` or `1Y`. Tickers with no history are left out, and the chart prices those at their live price. Cached like prices for 1D/1W and like technicals for longer ranges.

## Market-wide

### `GET /api/earnings?tickers=AAPL,MSFT`

Next scheduled earnings date per ticker: `{"AAPL": {"date": "2027-01-28"}, "VOO": {"date": null}}`. ETFs and tickers with nothing scheduled get `null`. Cached like fundamentals (6 h). Used for the bell's earnings reminders.

### `GET /api/macro`
Fear & Greed sentiment gauge. Computes a 0–100 score from VOO's deviation from its 200-day moving average (60% weight) and 14-day RSI (40% weight), plus an authoritative `label`/`severity` with override rules for extreme readings.
→ `{ fear_greed_score, label, severity, dma_deviation, rsi14 }`

`severity` is one of `danger` / `warning` / `neutral-bullish` / `neutral-bearish` / `caution` / `opportunity` — the frontend renders `label` directly rather than re-deriving its own zone text, so the gauge's headline and sub-label can never disagree with each other.

### `GET /api/news/{ticker}`
Ticker-specific news.

### `GET /api/market-news`
General market news, ranked into tiers (major wire services first).

Both news endpoints return items shaped like:
```json
{ "title": "...", "source": "...", "publishedAt": "...", "url": "...", "summary": "..." }
```
`title` and `summary` are passed through `_clean_text()` before being returned — Yahoo's raw feed embeds HTML (`<p>`, `&amp;`, etc.) in these fields, which is stripped and entity-decoded server-side so the frontend never has to deal with raw markup.

## Shared backend helpers (not endpoints)

| Function | Purpose |
|---|---|
| `_clean_text(raw)` | strips HTML tags/entities from a string, collapses whitespace. Uses `BeautifulSoup` + `html.unescape`. |
| `_parse_news(raw_news)` | normalizes yfinance's news list shape (which varies by version) into a consistent `{title, source, publishedAt, url, summary}` list |
| `_calc_rsi(series)` | Wilder-smoothed RSI over a pandas Series, used by `/api/macro` |
| `sf(val, decimals)` | "safe float" — coerces a value to a rounded float or `None`, used everywhere numeric data comes back from `yfinance` (which frequently returns `NaN`) |
