# File Map

Where everything lives. The frontend is grouped by feature: each folder under `src/features/` holds that feature's page, components, hooks, pure logic and tests side by side.

```
src/
  app/            entry point, App shell, URL routes, nav items, query client
  features/
    market/       Market page: chart, metrics, scores, quant models, watchlists
    portfolio/    Portfolio page: holdings, trades, charts
    network/      Network page: profile, follows, activity feed, friend portfolios
    news/         News page and the Fear & Greed gauge
    notifications/ bell, price alerts, earnings reminders, settings
    search/       ticker search
    auth/         sign in, sign up, password reset
  components/
    layout/       Header, Sidebar, BottomNav
    ui/           small shared pieces: Avatar, ConfirmModal, EmptyState, Logo, ThemeToggle
  lib/            API client, Supabase client, theme, formatters, metric definitions
  types/          shared TypeScript types for API responses and database rows
  styles/         global CSS (index.css imports the rest in order)
  test/           test helpers
backend/          FastAPI package (routers, cache, models, quant inputs)
api/index.py      Vercel entrypoint for the backend
e2e/              Playwright smoke tests and README screenshot script
tests/backend/    pytest API tests with yfinance mocked, JSON snapshots
supabase/         migrations, pgTAP tests, local CLI config
scripts/          seed_demo.py (demo account and sample investors)
docs/             this wiki; screenshots/ holds the README images
```

Tests sit next to the file they test (`Foo.tsx` and `Foo.test.jsx`).

## App shell (`src/app/`)

| File | Purpose |
|---|---|
| `main.tsx` | React root: error boundary, router, query client provider. Loaded by `index.html`. |
| `App.tsx` | Calls every data hook once, decides between `AuthPage`, `SetNewPasswordPage` and the dashboard, and renders the active tab (each tab is lazy-loaded). |
| `routes.ts` | URL ↔ tab mapping: `/stock/:ticker`, `/portfolio`, `/network`, `/u/:username`, `/news` |
| `nav.ts` | the four tabs, shared by the sidebar and the bottom tab bar |
| `queryClient.ts` | TanStack Query defaults (60 s stale time, no focus refetch, no retries) |

## Market (`src/features/market/`)

| File | Purpose |
|---|---|
| `MarketPage.tsx` | the Market tab: price row, chart, metrics, score cards, quant models, news |
| `PriceRow.tsx` | ticker, sector tags, price and change |
| `StockChart.tsx` | price chart with 1W / 1M / 6M / 1Y / ALL |
| `MetricsGrid.tsx` | Key Metrics: category pills and metric tiles with explanations |
| `MetricsSummaryCard.tsx` | the 0–100 score and verdict |
| `RuleBasedAssessmentCard.tsx` | narrative assessment that shares its score with the summary card; ETF analysis for funds |
| `AdoptionRedFlagCards.tsx` | Adoption Reality Check and Terminal Red Flag cards |
| `TechnicalSignalCard.tsx` | RSI / SMA / volume technical trigger |
| `QuantModelsCards.tsx` | Altman Z, Piotroski F and Beneish M cards |
| `ValuationBadge.tsx` | valuation context strip |
| `StockNewsFeed.tsx` | ticker news under the chart |
| `useStockData.ts` | chart, metrics, description and quant inputs for the active ticker |
| `useMarketQueries.ts` | TanStack Query keys and shared query options (also used by portfolio and network) |
| `useFolders.ts` | watchlist folders and their tickers (`folders`, `portfolio_items`) |
| `assessmentEngine.ts` | adoption and runway checks, technical trigger and the three quant model formulas |
| `metricsSummary.ts` | the canonical 0–100 score and verdict |
| `ratings.ts` | the bands that rate every metric (tile colour, Summary, Bull vs. Bear, tooltip scale) |
| `cardInfo.ts`, `CardInfo.tsx` | "What is this?" text and row on each Market card |
| `stockSegments.js` | ticker → segment tags for the price row |

The formulas are explained in [Scoring and Quant Models](./11-scoring-and-quant-models.md).

## Portfolio (`src/features/portfolio/`)

| File | Purpose |
|---|---|
| `PortfolioPage.tsx` | the Portfolio tab: balance, allocation pie, asset rows, growth and dividend charts. Also exports the pieces reused on a friend's portfolio. |
| `HoldingModal.tsx` | add or edit a holding, with ticker search |
| `TradeModal.tsx` | buy or sell an existing holding |
| `usePortfolio.ts` | portfolio folders, holdings, live prices, realized P/L, privacy toggle (`portfolio_folders`, `portfolio_holdings`) |
| `portfolioHistory.ts` | growth chart series: today's holdings priced at past closes from `/api/history` |

## Network (`src/features/network/`)

| File | Purpose |
|---|---|
| `NetworkPage.tsx` | the Network tab: profile card, follow requests, lists, edit profile |
| `NetworkFeed.tsx` | activity from people you follow, with live P&L |
| `UserPortfolioPage.tsx` | a followed investor's public portfolio (`/u/:username`) |
| `InvestorSearchBar.tsx` | find people to follow (header search on the Network tab) |
| `useSocial.ts` | profiles, follows, requests and the feed (`profiles`, `follow_requests`) |

## News (`src/features/news/`)

| File | Purpose |
|---|---|
| `NewsPage.tsx` | the News tab: market news ranked into trusted, opinion and other sources |
| `FearGreedBanner.tsx` | the sentiment gauge from `/api/macro` |

## Notifications (`src/features/notifications/`)

| File | Purpose |
|---|---|
| `NotificationBell.tsx` | bell, unread count, panel and settings |
| `PriceAlerts.tsx` | alert button and chips under the price row |
| `useNotifications.ts` | the user's notifications and read state, polled every minute |
| `useNotificationSettings.ts` | which notification types are muted |
| `usePriceAlerts.ts` | price alerts and the checker that fires them while the app is open |
| `useEarningsReminders.ts` | creates reminders for upcoming earnings of watched and held tickers |
| `notifications.ts` | text and date helpers for the bell |

## Search and auth

| File | Purpose |
|---|---|
| `search/SearchBar.tsx` | ticker search dropdown in the header |
| `search/useSearch.ts` | search box state and keyboard navigation |
| `search/useTickerSearch.ts` | debounced, cached `/api/search` query (also used by `HoldingModal`) |
| `auth/AuthPage.jsx` | sign in, invite-only sign up, password reset request, **Try the demo** |
| `auth/SetNewPasswordPage.jsx` | shown during a password-recovery session |
| `auth/useAuth.js` | session, sign in/up/out, password reset and recovery detection |

## Shared (`src/components/`, `src/lib/`, `src/types/`)

| File | Purpose |
|---|---|
| `components/layout/Header.tsx` | top bar: folder name and ticker chips, search, bell |
| `components/layout/Sidebar.tsx` | wide-screen nav and folder list; a drawer below 1024 px |
| `components/layout/BottomNav.tsx` | phone tab bar |
| `components/ui/ConfirmModal.tsx`, `useModal.ts` | the "are you sure?" dialog and its state |
| `components/ui/Avatar.tsx`, `EmptyState.tsx`, `Logo.tsx` | small shared pieces |
| `components/ui/ThemeToggle.tsx` | light/dark switch in the header |
| `lib/theme.ts` | theme state (`useTheme`, `setTheme`), chart colours and the hex → token mapping for dark mode |
| `lib/api.ts` | the only `fetch` to the backend, one method per endpoint |
| `lib/supabaseClient.ts` | Supabase client, or a no-op fallback when env vars are missing |
| `lib/formatters.ts` | currency, number and THB conversion helpers |
| `lib/constants.js` | the 18 metric definitions that drive `MetricsGrid`, chart colours |
| `types/api.ts`, `types/db.ts` | API response and database row types |
| `test/queryWrapper.jsx`, `test/renderApp.jsx` | render helpers for Vitest |

## Styles (`src/styles/`)

`index.css` imports the global files in order: tokens first, breakpoints near the end. The layout and notification components use CSS Modules next to their `.tsx` files instead. See [Design System](./04-design-system.md).

| File | Covers |
|---|---|
| `variables.css` | design tokens: fonts, type scale, colours, spacing, radii |
| `base.css` | reset and base element styles |
| `layout.css` | page shell |
| `header.css` | top bar, ticker chips |
| `dashboard.css` | metric cards, verdicts |
| `components.css` | buttons, badges and other small shared styles |
| `modals.css`, `holding-modal.css` | modal chrome |
| `auth.css` | sign-in screens |
| `portfolio.css` | portfolio layout |
| `responsive.css` | breakpoints |

## Backend (`backend/`, `api/`)

| File | Purpose |
|---|---|
| `api/index.py` | Vercel entrypoint: puts the repo root on `sys.path`, re-exports `app` |
| `backend/main.py` | FastAPI app, CORS, routers |
| `backend/routers/market.py` | `/api/search`, `/api/macro` |
| `backend/routers/stocks.py` | `/api/data`, `/api/etf-holdings`, `/api/technicals`, `/api/financials`, `/api/valuation` |
| `backend/routers/portfolio.py` | `/api/dividends`, `/api/bulk_prices`, `/api/bulk_sectors`, `/api/earnings`, `/api/history` |
| `backend/routers/news.py` | `/api/news`, `/api/market-news` |
| `backend/cache.py` | CDN cache headers and in-memory TTL cache |
| `backend/models.py` | Pydantic response models |
| `backend/validation.py` | ticker and query validation |
| `backend/quant.py` | raw statement inputs for the quant models |
| `backend/helpers.py` | `sf` (safe float) and sector name normalisation |

## Root

Only files that a tool requires at the repo root live here. Everything else sits in a folder.

| File | Purpose | Why it must be at the root |
|---|---|---|
| `index.html` | Vite entry, loads `src/app/main.tsx` | Vite serves and builds from the folder that holds it |
| `package.json`, `package-lock.json` | npm scripts, dependencies, Node version (`engines`) and the Prettier config | npm, CI and Vercel read them from the root |
| `vite.config.js` | Vite + Vitest config | Vite and Vitest look for it in the project root |
| `tsconfig.json` | TypeScript config | `tsc`, Vite and editors look for it in the root |
| `eslint.config.js` | ESLint config | ESLint looks for it from the folder it runs in |
| `vercel.json` | framework pin (`vite`) and rewrites | Vercel reads it from the root |
| `requirements.txt` | Python runtime dependencies | Vercel installs it for `api/index.py` |
| `requirements-dev.txt` | dev tools (pytest, ruff, httpx) on top of `requirements.txt` | kept next to `requirements.txt`, which it includes |
| `ruff.toml` | Python format config | the Python code sits in four folders (`api/`, `backend/`, `scripts/`, `tests/`), so one root config covers them all. A `pyproject.toml` is avoided on purpose: Vercel would read it as the dependency list instead of `requirements.txt` |
| `.gitignore`, `.prettierignore` | ignore lists | Git and Prettier read them from the root |
| `README.md`, `LICENSE` | project overview and licence | GitHub shows them from the root |

The e2e config lives in `e2e/playwright.config.ts` (run it with `npm run e2e`). pytest needs no config file: run `pytest` from the root and it finds `tests/`.

| `.github/workflows/` | `ci.yml` (every PR), `db-tests.yml` (database changes), `reset-demo.yml` (nightly demo reset) |
