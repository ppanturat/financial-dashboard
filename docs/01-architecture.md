# Architecture

How the pieces fit together. For where each file lives, see the [File Map](./02-file-map.md).

## The stack

| Layer | Technology | Notes |
|---|---|---|
| Language | TypeScript (strict) | `allowJs` is on; only the auth files and two constant modules are still `.js`/`.jsx` |
| UI | React 19 | function components and hooks; one class component (the top-level error boundary in `src/app/main.tsx`) |
| Build | Vite 8 | dev server and production bundle; each tab is its own lazily loaded chunk |
| Routing | React Router 7 | the tab and the market ticker live in the URL (see [URLs](#urls)) |
| Server state | TanStack Query 5 | market data fetching, caching and de-duplication |
| Styling | Plain CSS (`src/styles/`) plus CSS Modules for the layout, notification and theme components | design tokens in `variables.css`, light and dark themes; see [Design System](./04-design-system.md) |
| Charts | Recharts | price, allocation, growth and dividend charts |
| Icons | lucide-react | |
| Backend | FastAPI (Python 3.12) | `backend/` package, one router per area, served through `api/index.py` |
| Market data | `yfinance` | Yahoo Finance, no API key |
| Database and auth | Supabase (Postgres + Auth) | Row Level Security on every table; invite-only sign-up through an auth hook |
| Hosting | Vercel (Hobby plan) | static frontend plus one Python serverless function; see [Deployment](./10-deployment.md) |

## How a request flows

```mermaid
flowchart LR
    subgraph Browser["Browser (React SPA)"]
        UI[Pages and components]
        Hooks["Data hooks<br/>useFolders, usePortfolio, useSocial, ..."]
        RQ["TanStack Query<br/>market data cache"]
        UI --> Hooks
        UI --> RQ
    end

    subgraph Vercel
        CDN[(CDN cache)]
        Static[Static files<br/>dist/]
        Fn["Python function<br/>api/index.py → backend/"]
    end

    subgraph Supabase
        Auth[Auth<br/>+ invite-code hook]
        DB[(Postgres<br/>RLS on every table)]
    end

    Yahoo[(Yahoo Finance)]

    Browser -->|"GET /, /stock/NVDA, ..."| Static
    Hooks -->|"supabase-js<br/>user data"| DB
    Hooks -->|sign in / sign up| Auth
    RQ -->|"fetch /api/*"| CDN
    CDN -->|cache miss| Fn
    Fn -->|yfinance| Yahoo
```

There are two separate backends, and the browser talks to both directly:

- **Supabase** holds everything that belongs to a user. The frontend calls it through `@supabase/supabase-js` with the user's session. No FastAPI endpoint touches the database. Row Level Security policies are the only access control, so every table has them, and they are tested (see [Testing and CI](./09-testing-and-ci.md)).
- **FastAPI** serves public market data only. It has no database connection, no auth and no state beyond a short-lived in-memory cache. It is safe to cache at the CDN because the responses are the same for every user.

## Frontend data flow

- **User data** (Supabase) lives in one hook per slice, for example `useFolders`, `usePortfolio`, `useSocial` and `useNotifications`. `App.tsx` calls them once and passes the results down.
- **Market data** (FastAPI) goes through TanStack Query. Query keys and shared query options are in `src/features/market/useMarketQueries.ts`. The client in `src/app/queryClient.ts` treats a result as fresh for 60 s, with no refetch on window focus and no retries. Revisiting a ticker within a minute doesn't refetch.
- **`src/lib/api.ts`** is the only place that calls `fetch`. It points at `http://localhost:8000/api` on `localhost` and at `/api` everywhere else.
- **Scoring is client-side.** The 0–100 score, the assessment cards, the technical trigger and the three quant models are computed in the browser from the raw numbers the API returns. See [Scoring and Quant Models](./11-scoring-and-quant-models.md).

### A market data request

```mermaid
sequenceDiagram
    participant P as MarketPage
    participant Q as TanStack Query
    participant C as Vercel CDN
    participant F as FastAPI
    participant Y as Yahoo Finance

    P->>Q: useQuery(['stock', 'NVDA', '1M'])
    alt fresh in the browser cache (< 60 s)
        Q-->>P: cached data
    else
        Q->>C: GET /api/data/NVDA?timeframe=1M
        alt CDN copy fresh (s-maxage)
            C-->>Q: cached response
        else
            C->>F: forward request
            F->>F: in-memory TTL cache?
            F->>Y: yfinance (on miss)
            Y-->>F: prices, statements
            F-->>C: JSON + Cache-Control
            C-->>Q: response
        end
        Q-->>P: data
    end
    P->>P: compute score, checks, quant models
```

## URLs

Only the active tab, the market ticker and a viewed profile live in the URL (`src/app/routes.ts`). Folders, modals and filters are ordinary React state.

| Path | Shows |
|---|---|
| `/` | Market view, first ticker of the first watchlist |
| `/stock/:ticker` | Market view for one ticker, e.g. `/stock/NVDA` |
| `/portfolio` | Portfolio |
| `/network` | Network |
| `/u/:username` | A followed investor's public portfolio |
| `/news` | News feed |

Any other path redirects to `/`. `vercel.json` rewrites every non-API path to `index.html`, so these URLs work on reload and as shared links.

## Backend

```
api/index.py          Vercel entrypoint: adds the repo root to sys.path and re-exports `app`
backend/main.py       FastAPI app, CORS, router registration
backend/routers/      market.py, stocks.py, portfolio.py, news.py
backend/cache.py      CDN cache headers + in-memory TTL cache
backend/models.py     Pydantic response models (Swagger UI at /docs locally)
backend/validation.py ticker and query validation
backend/quant.py      raw inputs for the Altman, Piotroski and Beneish models
backend/helpers.py    shared helpers (safe floats, sector names)
```

Helpers stay out of `api/` on purpose: Vercel turns every `.py` file in `api/` into its own serverless function.

**Caching.** Good responses carry `Cache-Control: s-maxage=N, stale-while-revalidate=M`, so Vercel's CDN answers repeat requests without running Python. Each function instance also keeps an in-memory TTL cache. Prices stay fresh for 60 s, news for 10 min, technicals for 15 min and fundamentals for 6 h. Errors and fallbacks are never cached. The full table is in the [API Reference](./06-api-reference.md).

## Auth and access

- Email and password sign-in through Supabase Auth.
- **Invite-only sign-up:** a Postgres "before user created" auth hook rejects sign-ups without a valid code from `invite_codes`. This is enforced server-side, so it can't be bypassed from the browser.
- **Demo account:** a shared login, created and reset nightly by `scripts/seed_demo.py`. Database triggers and RLS stop it from changing its credentials or profile and keep it apart from real users.
- See [Database Schema](./03-database-schema.md) for the tables and policies, and [Development](./08-development.md) for how to create invite codes and run the seed.

### Sign-up and sign-in

```mermaid
sequenceDiagram
    actor U as Visitor
    participant A as AuthPage
    participant S as Supabase Auth
    participant H as hook_require_invite_code
    participant D as Postgres

    U->>A: Register (name, username, email, password, invite code)
    A->>D: is_username_available(username)
    D-->>A: true / false
    A->>S: signUp(email, password, metadata incl. code)
    S->>H: before user created
    H->>D: check invite_codes (uses left, not expired)
    alt valid code
        H->>D: use up one use
        H-->>S: allow
        S-->>U: confirmation email
    else missing or invalid
        H-->>S: reject
        S-->>A: error, shown on the form
    end
    U->>A: Sign in (or Try the demo)
    A->>S: signInWithPassword
    S-->>A: session
    A->>D: ensure a profiles row exists
```

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | frontend (Vercel + `.env`) | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | frontend | public anon key; RLS does the access control |
| `VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD` | frontend, optional | show the **Try the demo** button |
| `ALLOWED_ORIGINS` | backend, optional | extra CORS origins (comma-separated) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DEMO_PASSWORD` | seed script and the nightly reset workflow only | never in the frontend or in git |

If the Supabase variables are missing, `src/lib/supabaseClient.ts` falls back to a no-op client. The app then shows a clear sign-in error instead of crashing.

## What's not in this stack

- **No AI or LLM calls.** All scoring is deterministic and rule-based.
- **No server-side rendering.** The audience is the owner and invited friends, so SEO doesn't matter, and a static SPA keeps hosting simple.
- **No market data in the database.** An old nightly job that filled `global_metrics` was removed. The table remains: adding a ticker to a watchlist still upserts its symbol there, and nothing reads it. Market data is fetched live and cached at the edge.
