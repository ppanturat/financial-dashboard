# Deployment

The app runs on Vercel. Supabase hosts the database and auth separately.

## How Vercel builds it

```mermaid
flowchart LR
    PR[Push to a PR branch] --> CI[GitHub Actions<br/>lint, types, tests, e2e]
    PR --> Prev[Vercel preview build]
    CI --> Merge{Green?}
    Prev -.->|counts toward<br/>100 deploys/day| Merge
    Merge -->|squash merge| Main[main]
    Main --> Prod[Vercel production build]
    Prod --> Site[financial-dashboard-ppanturat.vercel.app]
    Mig[New file in supabase/migrations] -->|apply by hand<br/>before merging| DB[(Supabase)]
```

- **Trigger:** every push to a pull request branch builds a preview. Every merge to `main` deploys to production at [financial-dashboard-ppanturat.vercel.app](https://financial-dashboard-ppanturat.vercel.app).
- **Frontend:** `vercel.json` pins `"framework": "vite"`, so Vercel runs `npm run build` and serves `dist/`. Keep that line. Without it, Vercel guesses the framework from `package.json`, picks React Router because it's listed before Vite, and the build fails within seconds.
- **Backend:** `api/index.py` becomes one Python serverless function. Vercel installs `requirements.txt` for it. Every `/api/*` request is rewritten to it.
- **Client-side routes:** every other path is rewritten to `index.html`, so `/stock/NVDA` or `/u/someone` work on reload.

```json
{
  "framework": "vite",
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api/index.py" },
    { "source": "/((?!api/|assets/).*)", "destination": "/index.html" }
  ]
}
```

## Environment variables (Vercel → Project → Settings → Environment Variables)

| Variable | Needed | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | yes | public anon key |
| `VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD` | for the demo button | shared, public demo login |
| `ALLOWED_ORIGINS` | no | extra CORS origins for the API |

`VITE_*` values are compiled into the frontend bundle at build time. Redeploy after changing them. The Supabase service-role key never goes into Vercel; it only lives in GitHub Actions secrets for the nightly demo reset.

## Limits of the free (Hobby) plan

- **100 deployments a day.** Each push to a PR branch counts as one, so a busy day of small pushes can hit it. Vercel then marks the commit "Deployment rate limited — retry in 24 hours", and nothing deploys until the window passes. The live site keeps running the last good deployment. To avoid it, batch commits locally and push less often.
- A production deploy that was rate-limited doesn't retry by itself. Once the limit resets, either merge the next PR or open **Deployments → the latest production deployment → ⋯ → Redeploy**.
- Serverless functions have a bundle size limit. `yfinance` and `pandas` are the large dependencies, so keep `requirements.txt` to what the API actually imports.

## Caching in production

API responses carry `s-maxage` and `stale-while-revalidate` headers, so Vercel's CDN serves repeat requests without starting Python. The browser always revalidates (`max-age=0`), so a new deploy shows up immediately. TTLs are listed in the [API Reference](./06-api-reference.md).

## Releasing database changes

Database migrations are not applied by Vercel. Apply new files in `supabase/migrations/` to the live project before merging the code that needs them. See [Development → Database changes](./08-development.md#database-changes).

## Checklist for a change

1. CI is green: frontend, backend, E2E smoke, and database tests if `supabase/` changed.
2. The Vercel preview built successfully.
3. Any new migration has been applied to the live project.
4. Merge (squash). Production deploys from `main` within about a minute.
