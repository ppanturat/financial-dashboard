# Development

Run the app locally, change the database, and manage invite codes and the demo account.

## Prerequisites

- Node.js 22 (pinned in `package.json` under `engines`)
- Python 3.12
- A Supabase project, or the local Supabase stack (Docker + the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started))

## Run the app

```bash
# frontend
npm ci
# create .env.local first, see below
npm run dev                  # http://localhost:5173

# backend, in a second terminal
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn api.index:app --reload --port 8000   # Swagger UI at http://localhost:8000/docs
```

On `localhost` the frontend calls the backend at `http://localhost:8000/api`. In production it calls `/api` on the same origin.

`.env.local` (never committed):

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key

# optional: shows the "Try the demo" button
VITE_DEMO_EMAIL=demo@example.com
VITE_DEMO_PASSWORD=the-shared-demo-password
```

## Useful scripts

| Command | Does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` / `npm run preview` | production build / serve it |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript for the app and the e2e tests |
| `npm test` | Vitest unit and component tests |
| `npm run e2e` | Playwright smoke tests (first run: `npx playwright install chromium`) |
| `npm run screenshots` | regenerate the README screenshots |
| `npm run format` / `npm run format:check` | Prettier + Ruff |
| `pytest` | backend API tests |

## Code conventions

- **Formatting:** Prettier (no semicolons, single quotes, width 100) and Ruff (width 100). CI fails on unformatted code, so run `npm run format` before committing.
- **Feature folders:** a new screen or feature gets a folder in `src/features/`. Put its components, hooks, logic and tests there. Only code used by several features goes in `src/components/` or `src/lib/`.
- **Pages** are named `*Page.tsx`; hooks `useX.ts`; tests sit next to their file as `*.test.jsx` / `*.test.ts`.
- **Sizes:** use the `var(--fs-*)` type tokens for `fontSize`. Recharts tick sizes stay plain numbers.
- **Backend:** keep helpers in `backend/`, not `api/`, because Vercel makes every `.py` file in `api/` its own function.

## Database changes

The schema is the ordered SQL in `supabase/migrations/`. Never edit a migration that has already run on the live project; add a new one instead.

```bash
supabase migration new add_something   # creates supabase/migrations/<timestamp>_add_something.sql
supabase start                          # local Postgres + Auth with every migration applied
supabase db reset                       # re-apply all migrations from scratch after editing
supabase test db                        # pgTAP tests in supabase/tests/database/
supabase stop
```

Every new table needs RLS enabled, its policies, and a pgTAP test that a user can't read or change another user's rows (see `supabase/tests/database/rls.test.sql`).

**Applying to the live project.** Either:

- open each new migration file and run it in the Supabase dashboard's **SQL editor**, in filename order, or
- link the CLI once (`supabase link --project-ref <ref>`) and run `supabase db push`, which applies only the migrations the project hasn't run yet.

Apply a migration *before* merging frontend code that needs it. Hooks such as `useNotifications` stop quietly when their table is missing, but the feature won't work until the migration runs.

## Invite codes

Sign-up needs an invite code. The `public.hook_require_invite_code` Postgres function checks it inside Supabase Auth. It must be switched on once in the dashboard: **Authentication → Hooks → Before User Created → Postgres → `public.hook_require_invite_code`**. The local stack turns it on from `supabase/config.jsonc`.

To invite someone, run this in the SQL editor and send them the code:

```sql
insert into public.invite_codes (code, uses_left, note)
values ('FRIEND-' || upper(substr(md5(random()::text), 1, 8)), 1, 'for Mint')
returning code;
```

Add `expires_at` (for example `now() + interval '7 days'`) for a code that expires. Users created with the service-role key (the seed script, or **Add user** in the dashboard) skip the hook.

## Demo account

`scripts/seed_demo.py` creates the shared demo login and three sample investors (`maya_growth`, `ken_dividends`, `lena_index`), with watchlists, a public and a private portfolio, trades and follows. Every run deletes all seeded users (those with `app_metadata.seed = true`) and rebuilds them, so the same script is the reset. It needs only the Python standard library.

```bash
export SUPABASE_URL=https://your-project.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=your-service-role-key   # never in the frontend or in git
export DEMO_PASSWORD=pick-a-demo-password
python scripts/seed_demo.py
```

Then set `VITE_DEMO_EMAIL` and `VITE_DEMO_PASSWORD` in Vercel to show the **Try the demo** button. The demo password is public by design.

`.github/workflows/reset-demo.yml` runs the script every night at 03:00 Bangkok time (or by hand from the Actions tab). It needs the repository secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `DEMO_PASSWORD`, and skips with a notice until they exist.

The database stops the demo user from changing its email, phone, password, name, username or avatar, deleting its profile, uploading files, or seeing or following real users. Real users don't see the demo users either. See [Database Schema](./03-database-schema.md#demo-and-seed-users).
