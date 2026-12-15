# Stock Dashboard Wiki

How the project is built, organised, tested and run. For a quick overview and screenshots, see the [main README](../README.md).

## Start here

| Page | Read it when you want to |
|---|---|
| [Architecture](./01-architecture.md) | understand the stack, how data flows, URLs, auth and environment variables |
| [File Map](./02-file-map.md) | find where something lives (`src/features/*`, `backend/`, …) |
| [Development](./08-development.md) | run the app locally, change the database, create invite codes, seed the demo |

## Reference

| Page | Covers |
|---|---|
| [Features](./05-features.md) | every screen, what it does and which files implement it |
| [Scoring and Quant Models](./11-scoring-and-quant-models.md) | the 0–100 score, rule-based checks, Altman Z, Piotroski F, Beneish M, Fear & Greed |
| [API Reference](./06-api-reference.md) | every backend endpoint, validation and cache times |
| [Database Schema](./03-database-schema.md) | tables, RLS policies, triggers, invite codes, the demo account |
| [Design System](./04-design-system.md) | fonts, type scale, colours, layout and CSS conventions |
| [Testing and CI](./09-testing-and-ci.md) | the five test layers, how to run them, the CI workflows |
| [Deployment](./10-deployment.md) | Vercel setup, environment variables, the free-plan deploy limit, release checklist |
| [Build History](./07-history.md) | how the app got here and why things are the way they are |

## Quick facts

| | |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, Recharts |
| Backend | FastAPI (Python 3.12), stateless, market data from Yahoo Finance via `yfinance`, cached at the CDN |
| Database and auth | Supabase (Postgres + Auth), RLS on every table, invite-only sign-up |
| Hosting | Vercel: static frontend + one Python serverless function for `/api/*` |
| Tests | Vitest, pytest, pgTAP, Playwright, all run in GitHub Actions |
