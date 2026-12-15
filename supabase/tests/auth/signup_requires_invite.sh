#!/usr/bin/env bash
# End-to-end: sign up through the real Supabase Auth API on the local stack
# (supabase start) and check the invite-code hook accepts or rejects it.
# Usage: bash supabase/tests/auth/signup_requires_invite.sh
set -euo pipefail

status_json=$(supabase status -o json 2>/dev/null)
api=$(jq -r '.API_URL' <<<"$status_json")
anon=$(jq -r '.ANON_KEY' <<<"$status_json")
db=$(jq -r '.DB_URL' <<<"$status_json")
run_id=$(date +%s)$RANDOM
code="E2E-$run_id"
fail=0

signup() { # email, invite_code -> prints HTTP status
  local data='{}'
  [[ -n "$2" ]] && data=$(jq -nc --arg c "$2" '{invite_code: $c}')
  curl -s -o /tmp/signup_body.json -w '%{http_code}' "$api/auth/v1/signup" \
    -H "apikey: $anon" -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg e "$1" --argjson d "$data" '{email: $e, password: "correct-horse-42", data: $d}')"
}
expect() { # description, expected, actual
  if [[ "$2" == "$3" ]]; then echo "ok - $1"; else echo "not ok - $1 (expected $2, got $3)"; cat /tmp/signup_body.json; echo; fail=1; fi
}

psql "$db" -qc "insert into public.invite_codes (code, uses_left) values ('$code', 1)"

expect "sign-up without a code is rejected"  403 "$(signup "nocode-$run_id@test.local" '')"
expect "sign-up with a wrong code is rejected" 403 "$(signup "wrong-$run_id@test.local" 'WRONG-CODE')"
expect "sign-up with a valid code succeeds"   200 "$(signup "good-$run_id@test.local" "$code")"
expect "the same single-use code is then rejected" 403 "$(signup "again-$run_id@test.local" "$code")"

created=$(psql "$db" -Atc "select count(*) from auth.users where email like '%-$run_id@test.local'")
expect "exactly one user was created" 1 "$created"
profile=$(psql "$db" -Atc "select count(*) from public.profiles p join auth.users u on u.id = p.id where u.email = 'good-$run_id@test.local'")
expect "the new user got a profile" 1 "$profile"

exit $fail
