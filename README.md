# Stock Dashboard

A personal investing dashboard for researching US stocks and ETFs, tracking portfolios, and following friends' trades. Built for its owner and a few invited friends. It is informational only and gives no financial advice.

**Live demo:** [financial-dashboard-ppanturat.vercel.app](https://financial-dashboard-ppanturat.vercel.app). Click **Try the demo** on the sign-in page to look around without an account. Demo data resets every night.

[![CI](https://github.com/ppanturat/financial-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/ppanturat/financial-dashboard/actions/workflows/ci.yml)

| Market | Portfolio |
| --- | --- |
| ![Market page with a price chart, key metrics and watchlist folders](docs/screenshots/market.png) | ![Portfolio with total balance, allocation chart and growth chart](docs/screenshots/portfolio.png) |
| **Network** | **News** |
| ![Network feed showing trades from followed investors](docs/screenshots/network.png) | ![News page with the Fear & Greed gauge and market headlines](docs/screenshots/news.png) |

<p align="center"><img src="docs/screenshots/mobile-portfolio.png" alt="Portfolio on a phone, with the bottom tab bar" width="280"></p>

_Screenshots use made-up sample data, not live prices._

## Features

- **Market research:**
  - Watchlist folders and a price chart (1W to all-time).
  - 18 key metrics in five categories, each with an explanation.
  - A rule-based 0–100 score and verdict.
  - A technical trigger (RSI, SMA, volume), plus Adoption Reality Check and Terminal Red Flag cards.
  - **Quant models:** Altman Z, Piotroski F and Beneish M.
  - ETFs show their top holdings instead.
- **Portfolios:**
  - Several portfolios, with live P&L.
  - Buy and sell trades.
  - Realized P/L from sales.
  - Allocation, growth and dividend charts, in USD or THB.
  - Import a watchlist as a portfolio.
- **Network:** profiles, follow requests, public or private portfolios, a feed of friends' trades, and shareable friend portfolio links (`/u/username`).
- **News:** ranked market headlines and a Fear & Greed gauge.
- **Notifications:** follow activity, friends' trades, price alerts and earnings reminders, each type mutable.
- **Works on any screen,** in light or dark mode: a sidebar on desktop and a bottom tab bar on phones. Every tab, stock and profile has its own URL.
- **Invite-only sign-up,** plus a shared demo account.

How each score is calculated is documented in [Scoring and Quant Models](./docs/11-scoring-and-quant-models.md).

## Stack

| | |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, Recharts |
| Backend | FastAPI (Python 3.12) with `yfinance`, cached at Vercel's CDN |
| Database and auth | Supabase (Postgres + Auth), Row Level Security on every table |
| Hosting | Vercel |
| Tests | Vitest, pytest, pgTAP, Playwright, run in GitHub Actions on every PR |

The browser talks to Supabase directly for user data and to the FastAPI backend for market data. See [Architecture](./docs/01-architecture.md).

## Quick start

Needs Node 22, Python 3.12 and a Supabase project.

```bash
# 1. frontend
npm ci
printf 'VITE_SUPABASE_URL=https://your-project.supabase.co\nVITE_SUPABASE_ANON_KEY=your-anon-key\n' > .env.local
npm run dev                                   # http://localhost:5173

# 2. backend (second terminal)
pip install -r requirements-dev.txt
uvicorn api.index:app --reload --port 8000    # API docs at http://localhost:8000/docs

# 3. database: apply supabase/migrations/ to your project (see docs/08-development.md)
```

Checks:

```bash
npm run lint && npm run typecheck && npm test && npm run e2e
pytest
```

[Development](./docs/08-development.md) covers environment variables, database migrations, invite codes and the demo account seed.

## Documentation

| | |
|---|---|
| [Architecture](./docs/01-architecture.md) | stack, data flow, URLs, auth, environment variables |
| [File Map](./docs/02-file-map.md) | where everything lives |
| [Features](./docs/05-features.md) | every screen and how it works |
| [Scoring and Quant Models](./docs/11-scoring-and-quant-models.md) | the formulas behind every score |
| [API Reference](./docs/06-api-reference.md) | backend endpoints and cache times |
| [Database Schema](./docs/03-database-schema.md) | tables, RLS, triggers, invite codes, demo account |
| [Design System](./docs/04-design-system.md) | type scale, colours, layout |
| [Development](./docs/08-development.md) | local setup, migrations, invite codes, demo seed |
| [Testing and CI](./docs/09-testing-and-ci.md) | test layers and workflows |
| [Deployment](./docs/10-deployment.md) | Vercel setup, limits, release checklist |
| [Build History](./docs/07-history.md) | how the app got here |

## Disclaimer

This is a personal side project, **not a financial product**.

- **Not financial advice.** Prices, metrics, charts and assessment cards are for information and education only. Nothing here is a recommendation to buy, sell or hold any security. Do your own research and consult a licensed financial advisor before investing.
- **Third-party data.** All market data comes from Yahoo Finance through the `yfinance` library. It can be delayed, incomplete or wrong. Check anything important with your broker or an official source.
- **No warranty.** The software is provided "as is" (see [LICENSE](./LICENSE)).

## License

[MIT](./LICENSE). This covers the code only. It grants no rights to the third-party market data the app fetches at runtime, which belongs to its providers (e.g. Yahoo Finance) and is subject to their terms.
