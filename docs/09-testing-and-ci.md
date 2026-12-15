# Testing and CI

Five layers of checks. All of them run in GitHub Actions, so a pull request can only merge once they're green.

| Layer | Tool | Where | What it covers |
|---|---|---|---|
| Static | ESLint, TypeScript (strict), Prettier, Ruff | whole repo | lint rules, types for the app and e2e tests, formatting |
| Frontend unit / component | Vitest + Testing Library (jsdom) | `src/**/*.test.*` | scoring and quant formulas, routes, hooks with a mocked Supabase, components with mocked API |
| Backend | pytest + FastAPI `TestClient` | `tests/backend/` | every endpoint with `yfinance` mocked, validation, caching |
| Database | pgTAP + shell scripts on a local Supabase | `supabase/tests/` | RLS on every table, invite-code hook, demo account restrictions |
| End to end | Playwright | `e2e/` | the built app signs in and opens every tab and URL on desktop and phone |

## Frontend tests

```bash
npm test                     # all Vitest tests once
npx vitest src/features/market   # one folder, in watch mode
```

- Tests live next to the code they test.
- `src/test/queryWrapper.jsx` gives each test a fresh TanStack Query client, and `src/test/renderApp.jsx` renders the whole app at a given URL.
- Supabase is mocked per test file with `vi.mock('../../lib/supabaseClient')`; API calls with `vi.mock('../../lib/api')`.
- Two Vitest gotchas seen in this repo:
  - Testing Library cleanup must be registered with `afterEach(cleanup)`.
  - In `beforeEach(() => mock.mockReset())` the arrow returns the mock, which Vitest treats as a teardown function and the hook hangs. Use a block body: `beforeEach(() => { mock.mockReset() })`.

## Backend tests

```bash
pip install -r requirements-dev.txt
pytest
```

`tests/backend/fake_yfinance.py` replaces `yfinance.Ticker` with fixed data. Tests patch the module attribute (`api.index.yf.Ticker`); don't rebind `api.index.yf` itself. Each endpoint's response is compared with a JSON snapshot in `tests/backend/snapshots/`. After an intended change, regenerate them with `UPDATE_SNAPSHOTS=1 pytest` and review the diff. An autouse fixture clears the caches between tests.

## Database tests

```bash
supabase start
supabase test db                                   # pgTAP
bash supabase/tests/auth/signup_requires_invite.sh # sign-up through Auth needs a code
bash supabase/tests/auth/demo_account.sh           # seed, reset and demo restrictions
supabase stop
```

## End-to-end smoke tests

```bash
npx playwright install chromium   # once
npm run e2e
```

- `e2e/playwright.config.ts` builds the app against a fake Supabase URL, serves it with `vite preview`, and runs `e2e/*.e2e.ts` on a desktop and a Pixel 7 viewport.
- `e2e/fakeBackend.ts` answers Supabase and `/api` requests at the network layer, reusing the backend snapshots. No keys or accounts are needed.
- A test fails on any uncaught error or console error.
- `npm run screenshots` uses the same fake backend with richer sample data to regenerate `docs/screenshots/`. It is skipped in the normal run.

## CI workflows

```mermaid
flowchart TD
    PR[Pull request] --> FE[Frontend job<br/>ESLint · tsc · Prettier · Vitest · build]
    PR --> BE[Backend job<br/>Ruff · py_compile · pytest]
    PR --> E2E[E2E job<br/>Playwright: desktop + Pixel 7]
    PR -->|supabase/ or scripts/ changed| DBT[Database job<br/>pgTAP · invite hook · demo account]
    FE & BE & E2E & DBT --> OK{All green}
    OK --> M[Merge]
    Cron[03:00 Bangkok nightly] --> Reset[reset-demo.yml<br/>scripts/seed_demo.py]
```

| Workflow | Runs on | Jobs |
|---|---|---|
| `ci.yml` | every pull request and push to `main` | **Frontend:** lint, typecheck, Prettier, Vitest, build. **Backend:** Ruff, compile, pytest. **E2E smoke:** Playwright, with failure artifacts kept for 7 days. |
| `db-tests.yml` | changes under `supabase/` or `scripts/` | local Supabase, pgTAP, invite-code and demo-account scripts |
| `reset-demo.yml` | nightly at 03:00 Bangkok time, or by hand | rebuilds the demo data (not a test) |

Vercel also builds a preview for every pull request. Its status shows up next to the CI checks. See [Deployment](./10-deployment.md) for its daily limit.
