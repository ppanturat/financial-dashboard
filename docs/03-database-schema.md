# Database Schema

Postgres via Supabase. The schema lives in `supabase/migrations/` as ordered SQL files (the first one, `20260801000000_initial_schema.sql`, is the old root-level `local.sql` without its drop-everything preamble). For a fresh project, run the files in order in the Supabase SQL editor, or use `supabase start` for a local copy. For an existing database, run only the migrations it doesn't have yet. RLS is covered by pgTAP tests in `supabase/tests/database/` (`supabase test db`).

## Entity overview

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "has (created on sign-up)"
    PROFILES ||--o{ FOLDERS : "owns watchlists"
    FOLDERS ||--o{ PORTFOLIO_ITEMS : "holds tickers"
    PROFILES ||--o{ PORTFOLIO_FOLDERS : "owns portfolios"
    PORTFOLIO_FOLDERS ||--o{ PORTFOLIO_HOLDINGS : "holds positions"
    PROFILES ||--o{ FOLLOW_REQUESTS : "requests / is requested"
    PROFILES ||--o{ NOTIFICATIONS : receives
    PROFILES ||--o{ PRICE_ALERTS : sets
    PROFILES ||--o| NOTIFICATION_SETTINGS : "mutes types"
    INVITE_CODES }o--o{ AUTH_USERS : "used by (checked by auth hook)"

    PORTFOLIO_FOLDERS {
        int8 id PK
        uuid user_id FK
        text name
        bool is_public
        numeric realized_pnl
    }
    PORTFOLIO_HOLDINGS {
        int8 id PK
        int8 folder_id FK
        text ticker
        numeric amount
        numeric buy_price
    }
    FOLLOW_REQUESTS {
        int8 id PK
        uuid requester_user_id FK
        uuid target_user_id FK
        text status
    }
```

`global_metrics` (a leftover ticker list, see below) and `earnings_reminders_sent` (internal bookkeeping) are left out of the diagram.

**Two separate "list of tickers" systems, on purpose:** `folders`/`portfolio_items` are Market View *watchlists* (just tickers, no position data). `portfolio_folders`/`portfolio_holdings` are actual *investment portfolios* (ticker + shares + buy price). They're intentionally separate features, not duplicated code.

## Tables

### `profiles`

One row per user, created automatically by the `handle_new_user()` trigger on `auth.users` insert.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, PK | same as `auth.users.id` |
| `username` | text | case-insensitive unique index — see RLS/indexes below |
| `name` | text | |
| `display_name` | text | |
| `avatar_url` | text | |
| `portfolio_public` | bool, default false | legacy column, not read anywhere in current frontend code |
| `created_at` | timestamptz | |

### `folders` + `portfolio_items`

Market View watchlists.

| Table | Key columns |
|---|---|
| `folders` | `id` (uuid PK), `user_id` → `profiles`, `name` |
| `portfolio_items` | `id` (uuid PK), `folder_id` → `folders`, `user_id` → `profiles`, `ticker`, unique on `(folder_id, ticker)` |

The frontend upserts a bare `{ ticker }` row into `global_metrics` before inserting into `portfolio_items` (see `useFolders.ts`) — this predates the current schema and is kept as a defensive no-op in case any deployment still has a foreign key from `portfolio_items.ticker` to `global_metrics.ticker`.

### `portfolio_folders` + `portfolio_holdings`

Actual investment portfolios.

| Table | Key columns |
|---|---|
| `portfolio_folders` | `id` (int8 identity PK), `user_id` → `profiles`, `name`, `is_public` (bool), `realized_pnl` (numeric, default 0) |
| `portfolio_holdings` | `id` (int8 identity PK), `folder_id` → `portfolio_folders`, `user_id` → `profiles`, `ticker`, `amount`, `buy_price` |

`is_public` is the flag that controls what shows up in other users' Network feed and holdings view.

`realized_pnl` totals (sale price − average cost) × shares over every sale in the portfolio. It lives on the folder so it survives deleting a fully sold holding. The app adds to it through `record_realized_pnl(folder_id, amount)`, an atomic increment that runs as the caller (security invoker), so RLS applies and a call on someone else's portfolio does nothing.

### `global_metrics`

```sql
CREATE TABLE public.global_metrics (
    ticker varchar PRIMARY KEY
);
```

Just a ticker lookup — nothing else. This table used to carry `revenue_yoy`/`fcf`/`war_chest_ratio`/`last_updated`/`ai_scan` columns, populated nightly by a since-deleted GitHub Actions job (`engine.py`). None of that data was read by the current frontend (metrics are computed live by the FastAPI backend instead), so the dead columns were dropped. The `SELECT`/`INSERT` policies remain open to all authenticated users since there's nothing left in this table worth restricting; there is deliberately **no UPDATE policy** (see RLS below).

### `follow_requests`

The social graph — the only follow table in the schema.

| Column | Type |
|---|---|
| `id` | int8 identity, PK |
| `requester_user_id`, `target_user_id` | uuid → `profiles` |
| `status` | text, `'pending'` \| `'accepted'` |
| unique on `(requester_user_id, target_user_id)` | prevents duplicate/spam requests |

An earlier, differently-shaped `follows` table (`follower_id`/`followee_id`) existed alongside this one but was never used by any frontend feature — confirmed via a full-codebase grep before removing it.

### `invite_codes`

Sign-up is invite-only. Each row is a code a friend can use once (or `uses_left` times).

| Column | Type |
|---|---|
| `code` | text, PK, upper-case, at least 6 characters |
| `uses_left` | int, default 1 |
| `expires_at` | timestamptz, optional |
| `note` | text, optional (who the code is for) |
| `used_by` | uuid[], ids of the users who signed up with it |

The check happens in Supabase Auth, not the browser: the **Before User Created** hook calls `public.hook_require_invite_code(event)`, which reads `invite_code` from the sign-up's user metadata, uses up one slot atomically, and returns a 403 error if the code is missing, unknown, used up or expired. Users created through the admin API with the service-role key (the seed script, or "Add user" in the dashboard) don't go through the hook. RLS is on with no policies, so browsers can't read the table, and only `supabase_auth_admin` can execute the function.

Create a code in the SQL editor:

```sql
insert into public.invite_codes (code, uses_left, note)
values ('FRIEND-' || upper(substr(md5(random()::text), 1, 8)), 1, 'for Mint')
returning code;
```

### `notifications`

What the header bell shows. Only database triggers write it (they run as the table owner), so a browser can't create a notification for anyone, itself included.

| Column | Type |
|---|---|
| `id` | int8 identity, PK |
| `user_id` | uuid → `profiles`, who sees it |
| `actor_id` | uuid → `profiles`, who caused it (null for price alerts) |
| `type` | `'follow_request'` \| `'follow_accepted'` \| `'friend_trade'` \| `'price_alert'` |
| `data` | jsonb: `request_id`, or `ticker`/`action`/`shares`/`price`/`portfolio_name`, or the alert's `ticker`/`direction`/`target_price`/`price` |
| `read_at` | timestamptz, null while unread |

Triggers: a new pending follow request notifies the target; accepting notifies the requester (and marks the request's notification read); cancelling removes it. A new holding, or a change in shares, in a **public** portfolio notifies the owner's accepted followers (0-share rows don't count). Marking a price alert triggered notifies its owner. RLS: users read, mark read (`read_at` is the only updatable column) and delete their own rows.

### `price_alerts`

"Tell me when TICKER goes above/below PRICE". Owner-only RLS, at most 50 open alerts per user. The app checks open alerts against `/api/bulk_prices` every 5 minutes while it's open and sets `triggered_at`/`triggered_price` on a hit, which fires the notification once.

### `notification_settings`

One row per user: `muted_types text[]` (any of the notification types). A before-insert trigger on `notifications` drops muted types, so nothing muted is ever created. Owner-only RLS.

### Earnings reminders

`notify_earnings(ticker, date)` (security definer, signed-in users) makes an `earnings` notification when the ticker is in the caller's watchlist or non-empty holdings and the date is within 7 days. `earnings_reminders_sent` (no client access) remembers each (user, ticker, date), so a report reminds once even after the bell is cleared. The app gets dates from `GET /api/earnings` every 6 hours while open.

## Demo and seed users

`scripts/seed_demo.py` creates users through the Auth admin API and marks them in `auth.users.raw_app_meta_data` (only the service-role key can set this): `{"seed": true}` for every seeded user, plus `"demo": true` for the shared demo login. Migration `20261215020000_demo_account.sql` adds:

- `public.is_seed_user(uid)` and `public.is_demo_user()` helpers (the second reads the JWT's `app_metadata`).
- Restrictive policies so seed users and real users can't see each other's profiles or send each other follow requests. The demo world and the real one never mix.
- For the demo user: no profile delete (restrictive policy), no changes to `username`/`name`/`display_name`/`avatar_url` (trigger `guard_demo_profile`), no Storage uploads, and no changes to email, phone or password (trigger `guard_demo_auth_user` on `auth.users`; Supabase Auth's update fails, sign-ins still work).

## Row-Level Security (RLS)

RLS is enabled on every table. The general pattern: users have full `ALL` access to rows where `auth.uid() = user_id`, and narrower `SELECT`-only policies grant read access to followers for public content.

Notable policies:

- **`portfolio_folders`**: owners get full access; other authenticated users can `SELECT` a folder only if `is_public = true` AND there's an `accepted` row in `follow_requests` linking them to the owner.
- **`portfolio_holdings`**: same pattern, checked via a join back to `portfolio_folders`.
- **`follow_requests`**: both people can read and delete a request. Only the requester can create one, and only as `pending`; only the target can change `status` (to `accepted` or `rejected`). Clients may update the `status` column only. Before migration `20261215020000_demo_account.sql`, a requester could create or flip their own request to `accepted` and read the target's public portfolio without approval.
- **`global_metrics`**: `SELECT` and `INSERT` are open to all authenticated users. There is **no UPDATE policy** — an earlier version had `FOR UPDATE TO authenticated USING (true)`, which let any logged-in user overwrite any row in this shared/global table (including tickers other users were actively looking at). Since the table now only holds a ticker column with nothing else worth protecting, the simplest fix was removing the ability to update rows at all rather than trying to scope it.

## Indexes

```sql
idx_folders_user_id              ON folders(user_id)
idx_portfolio_items_folder_id    ON portfolio_items(folder_id)
idx_portfolio_folders_user_id    ON portfolio_folders(user_id)
idx_portfolio_holdings_folder_id ON portfolio_holdings(folder_id)
idx_follow_requests_lookup       ON follow_requests(requester_user_id, target_user_id, status)
idx_profiles_username_unique     ON profiles(lower(username)) WHERE username IS NOT NULL AND username <> ''
```

The username index is case-insensitive and partial (excludes null/empty usernames) — it replaced an application-level check-then-insert in `useAuth` that was a race condition (two simultaneous signups could both pass the uniqueness check before either finished inserting).

## Resolved issues

Earlier drafts of this page listed four open issues against this schema. All four have since been applied to the schema (now `supabase/migrations/`, and, for an already-provisioned database, via `schema_fixes_v2.sql`):

1. ~~`global_metrics` UPDATE policy wide open~~ — policy removed.
2. ~~`global_metrics` dead metric columns~~ — dropped, table is now ticker-only.
3. ~~`profiles.username` no DB-level uniqueness~~ — case-insensitive unique index added.
4. ~~`follows` table unused~~ — dropped.
