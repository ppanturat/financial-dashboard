#!/usr/bin/env bash
# End-to-end: seed the demo account on the local stack (supabase start), then use
# the real Auth and REST APIs as the demo user to check its restrictions.
# Usage: bash supabase/tests/auth/demo_account.sh
set -euo pipefail

status_json=$(supabase status -o json 2>/dev/null)
api=$(jq -r '.API_URL' <<<"$status_json")
anon=$(jq -r '.ANON_KEY' <<<"$status_json")
export SUPABASE_URL="$api"
export SUPABASE_SERVICE_ROLE_KEY=$(jq -r '.SERVICE_ROLE_KEY' <<<"$status_json")
export DEMO_PASSWORD="demo-e2e-password"
export DEMO_EMAIL="demo@example.com"
fail=0

expect() { # description, expected, actual
  if [[ "$2" == "$3" ]]; then echo "ok - $1"; else echo "not ok - $1 (expected $2, got $3)"; fail=1; fi
}

# a real (non-seed) user, created through the admin API
curl -s -o /dev/null "$api/auth/v1/admin/users" \
  -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"email":"real-e2e@test.local","password":"real-password-1","email_confirm":true,"user_metadata":{"username":"real_e2e"}}'

# Production has foreign keys from watchlist/holding tickers to global_metrics
# that the migrations don't create. Mirror them here and start from an empty
# ticker list, so the seed has to fill global_metrics first.
db=$(jq -r '.DB_URL' <<<"$status_json")
psql "$db" -q <<'SQL'
delete from public.global_metrics;
alter table public.portfolio_items drop constraint if exists portfolio_items_ticker_fkey;
alter table public.portfolio_items add constraint portfolio_items_ticker_fkey
  foreign key (ticker) references public.global_metrics(ticker);
SQL

python3 scripts/seed_demo.py
python3 scripts/seed_demo.py   # second run = nightly reset, must be idempotent

login() {
  curl -s "$api/auth/v1/token?grant_type=password" -H "apikey: $anon" \
    -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg e "$1" --arg p "$2" '{email: $e, password: $p}')" | jq -r '.access_token // empty'
}
token=$(login "$DEMO_EMAIL" "$DEMO_PASSWORD")
expect "demo user can sign in" yes "$([[ -n "$token" ]] && echo yes || echo no)"

rest() { curl -s "$api/rest/v1/$1" -H "apikey: $anon" -H "Authorization: Bearer $token"; }
expect "demo sees its 3 watchlists" 3 "$(rest 'folders?select=id' | jq length)"
expect "demo sees 4 seed profiles and no real users" 4 "$(rest 'profiles?select=username' | jq length)"
expect "demo's Network feed has followed portfolios" 3 "$(rest 'portfolio_folders?select=id&is_public=eq.true' | jq length)"
expect "demo's bell has Lena's follow request" 1 "$(rest 'notifications?select=id&type=eq.follow_request' | jq length)"
expect "demo's bell has this week's trades by people it follows" 2 "$(rest 'notifications?select=id&type=eq.friend_trade' | jq length)"

code() { # method, path, body -> HTTP status
  curl -s -o /dev/null -w '%{http_code}' -X "$1" "$api$2" -H "apikey: $anon" \
    -H "Authorization: Bearer $token" -H 'Content-Type: application/json' -d "$3"
}
pw=$(code PUT /auth/v1/user '{"password":"new-password-123"}')
expect "demo cannot change its password" yes "$([[ "$pw" -ge 400 ]] && echo yes || echo "no ($pw)")"
em=$(code PUT /auth/v1/user '{"email":"attacker@test.local"}')
expect "demo cannot change its email" yes "$([[ "$em" -ge 400 ]] && echo yes || echo "no ($em)")"
code DELETE "/rest/v1/profiles?username=eq.demo" "" >/dev/null
still=$(rest 'profiles?select=id&username=eq.demo' | jq length)
expect "demo cannot delete its profile" 1 "$still"

token=$(login "$DEMO_EMAIL" "$DEMO_PASSWORD")
expect "demo password still works afterwards" yes "$([[ -n "$token" ]] && echo yes || echo no)"
real=$(login real-e2e@test.local real-password-1)
expect "real user still signs in" yes "$([[ -n "$real" ]] && echo yes || echo no)"
token=$real
expect "real user doesn't see seed users" 0 "$(rest 'profiles?select=id&username=in.(demo,maya_growth,ken_dividends,lena_index)' | jq length)"

exit $fail
