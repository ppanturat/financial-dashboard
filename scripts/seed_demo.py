"""Create or reset the demo account and its sample data.

Every run wipes all seeded users (and everything they own) and builds them again,
so it doubles as the nightly reset. It only ever deletes users whose
app_metadata has "seed": true, which only this script sets.

Users created here go through the Auth admin API, so they skip the invite-code
hook and need no email confirmation.

Usage (needs Python 3.10+, no extra packages):

    export SUPABASE_URL=https://<project-ref>.supabase.co
    export SUPABASE_SERVICE_ROLE_KEY=<service-role key>   # never put this in the frontend
    export DEMO_PASSWORD=<the shared demo password>
    python scripts/seed_demo.py

Optional: DEMO_EMAIL (default demo@example.com).
"""

from __future__ import annotations

import json
import os
import secrets
import sys
import urllib.error
import urllib.request
from datetime import UTC, datetime, timedelta

DEMO_EMAIL_DEFAULT = "demo@example.com"

# Sample investors. Their passwords are random each run: nobody signs in as them.
PERSONAS = [
    {"key": "maya", "username": "maya_growth", "name": "Maya Chen"},
    {"key": "ken", "username": "ken_dividends", "name": "Ken Watanabe"},
    {"key": "lena", "username": "lena_index", "name": "Lena Fischer"},
]

DEMO_PROFILE = {"key": "demo", "username": "demo", "name": "Demo Investor"}

WATCHLISTS = {
    "demo": {
        "Big Tech": ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META"],
        "ETFs": ["VOO", "QQQ", "SCHD", "VTI"],
        "Watching": ["PLTR", "AMD", "COST"],
    },
    "maya": {"AI plays": ["NVDA", "PLTR", "CRWD", "SNOW"]},
    "ken": {"Income": ["SCHD", "KO", "JNJ", "O", "PEP"]},
    "lena": {"Core": ["VTI", "VXUS", "BND"]},
}

# portfolio name -> (is_public, [(ticker, shares, buy price, days ago)])
PORTFOLIOS = {
    "demo": {
        "Long-term": (
            True,
            [
                ("VOO", 12, 482.10, 120),
                ("AAPL", 15, 189.50, 95),
                ("NVDA", 20, 116.40, 60),
                ("MSFT", 6, 412.00, 30),
            ],
        ),
        "Trading": (False, [("TSLA", 5, 241.00, 14), ("AMD", 10, 152.30, 7)]),
    },
    "maya": {
        "Growth bets": (
            True,
            [
                ("NVDA", 25, 98.20, 150),
                ("PLTR", 80, 24.10, 90),
                ("CRWD", 6, 310.00, 20),
                ("SHOP", 15, 78.50, 3),
            ],
        )
    },
    "ken": {
        "Dividend income": (
            True,
            [
                ("SCHD", 60, 27.30, 200),
                ("KO", 40, 61.20, 110),
                ("JNJ", 12, 152.00, 45),
                ("O", 30, 55.40, 5),
            ],
        )
    },
    "lena": {
        "Lazy 3-fund": (
            True,
            [("VTI", 30, 265.00, 180), ("VXUS", 50, 60.10, 180), ("BND", 40, 72.50, 2)],
        )
    },
}

# (requester, target, status): demo follows Maya and Ken, Maya follows demo back,
# and Lena's request to demo is waiting so the Requests tab isn't empty.
FOLLOWS = [
    ("demo", "maya", "accepted"),
    ("demo", "ken", "accepted"),
    ("maya", "demo", "accepted"),
    ("lena", "demo", "pending"),
    ("demo", "lena", "pending"),
]


class Supabase:
    def __init__(self, url: str, service_key: str):
        self.url = url.rstrip("/")
        self.headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
        }

    def request(self, method: str, path: str, body=None, headers=None):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(
            self.url + path, data=data, method=method, headers={**self.headers, **(headers or {})}
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as err:
            detail = err.read().decode(errors="replace")
            raise SystemExit(f"{method} {path} failed: HTTP {err.code} {detail}") from None

    # Auth admin API
    def list_users(self):
        users, page = [], 1
        while True:
            batch = self.request("GET", f"/auth/v1/admin/users?page={page}&per_page=1000")
            batch = batch.get("users", []) if isinstance(batch, dict) else batch
            users += batch
            if len(batch) < 1000:
                return users
            page += 1

    def create_user(self, email, password, user_metadata, app_metadata):
        return self.request(
            "POST",
            "/auth/v1/admin/users",
            {
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": user_metadata,
                "app_metadata": app_metadata,
            },
        )

    def delete_user(self, user_id):
        self.request("DELETE", f"/auth/v1/admin/users/{user_id}")

    # PostgREST (service role bypasses RLS)
    def insert(self, table, rows, returning=True):
        prefer = "return=representation" if returning else "return=minimal"
        return self.request("POST", f"/rest/v1/{table}", rows, {"Prefer": prefer})

    def has_table(self, table) -> bool:
        try:
            self.request("GET", f"/rest/v1/{table}?limit=0")
        except SystemExit:
            return False
        return True

    def delete_where_in(self, table, column, values):
        ids = ",".join(values)
        self.request("DELETE", f"/rest/v1/{table}?{column}=in.({ids})")

    def update_where_in(self, table, column, values, patch):
        ids = ",".join(values)
        self.request("PATCH", f"/rest/v1/{table}?{column}=in.({ids})", patch)


def is_seed(user) -> bool:
    return bool((user.get("app_metadata") or {}).get("seed"))


def wipe_seed_users(sb: Supabase) -> int:
    seeded = [u for u in sb.list_users() if is_seed(u)]
    if seeded:
        ids = [u["id"] for u in seeded]
        # profiles has no FK to auth.users: delete it first, which cascades to
        # folders, watchlist items, portfolios, holdings and follow requests.
        sb.delete_where_in("profiles", "id", ids)
        for uid in ids:
            sb.delete_user(uid)
    return len(seeded)


def seed(sb: Supabase, demo_email: str, demo_password: str) -> dict:
    ids = {}
    for person in [DEMO_PROFILE, *PERSONAS]:
        is_demo = person is DEMO_PROFILE
        email = demo_email if is_demo else f"{person['username']}@example.com"
        password = demo_password if is_demo else secrets.token_urlsafe(24)
        app_meta = {"seed": True, "demo": True} if is_demo else {"seed": True}
        user = sb.create_user(
            email, password, {"username": person["username"], "name": person["name"]}, app_meta
        )
        ids[person["key"]] = user["id"]

    # the signup trigger made the profiles; fill the rest in
    sb.update_where_in("profiles", "id", list(ids.values()), {"portfolio_public": True})

    now = datetime.now(UTC)

    # Known-tickers list. The app adds to it before a watchlist insert, and the
    # production DB has foreign keys from watchlist tickers to it, so fill it first.
    tickers = {
        t for folders in WATCHLISTS.values() for symbols in folders.values() for t in symbols
    }
    tickers |= {
        t for portfolios in PORTFOLIOS.values() for _, rows in portfolios.values() for t, *_ in rows
    }
    sb.request(
        "POST",
        "/rest/v1/global_metrics",
        [{"ticker": t} for t in sorted(tickers)],
        {"Prefer": "resolution=ignore-duplicates,return=minimal"},
    )

    for key, folders in WATCHLISTS.items():
        for name, symbols in folders.items():
            folder = sb.insert("folders", {"user_id": ids[key], "name": name})[0]
            sb.insert(
                "portfolio_items",
                [{"user_id": ids[key], "folder_id": folder["id"], "ticker": t} for t in symbols],
                returning=False,
            )

    for key, portfolios in PORTFOLIOS.items():
        for name, (is_public, holdings) in portfolios.items():
            oldest = max(days for *_, days in holdings)
            pf = sb.insert(
                "portfolio_folders",
                {
                    "user_id": ids[key],
                    "name": name,
                    "is_public": is_public,
                    "created_at": (now - timedelta(days=oldest + 1)).isoformat(),
                },
            )[0]
            sb.insert(
                "portfolio_holdings",
                [
                    {
                        "user_id": ids[key],
                        "folder_id": pf["id"],
                        "ticker": ticker,
                        "amount": shares,
                        "buy_price": price,
                        "created_at": (now - timedelta(days=days)).isoformat(),
                    }
                    for ticker, shares, price, days in holdings
                ],
                returning=False,
            )

    sb.insert(
        "follow_requests",
        [
            {"requester_user_id": ids[a], "target_user_id": ids[b], "status": status}
            for a, b, status in FOLLOWS
        ],
        returning=False,
    )

    # The follows above go in after the holdings, so the database made no
    # "friend bought" notifications. Give the demo's bell the last week's trades
    # of the people it follows, dated when they happened. Skipped until the
    # notifications migration is applied.
    if sb.has_table("notifications"):
        followed = {b for a, b, status in FOLLOWS if a == "demo" and status == "accepted"}
        rows = [
            {
                "user_id": ids["demo"],
                "actor_id": ids[key],
                "type": "friend_trade",
                "data": {
                    "ticker": ticker,
                    "action": "buy",
                    "shares": shares,
                    "price": price,
                    "portfolio_name": name,
                },
                "created_at": (now - timedelta(days=days)).isoformat(),
            }
            for key in sorted(followed)
            for name, (is_public, holdings) in PORTFOLIOS.get(key, {}).items()
            if is_public
            for ticker, shares, price, days in holdings
            if days <= 7
        ]
        if rows:
            sb.insert("notifications", rows, returning=False)
    return ids


def main() -> int:
    url = os.environ.get("SUPABASE_URL", "").strip()
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    demo_password = os.environ.get("DEMO_PASSWORD", "")
    demo_email = os.environ.get("DEMO_EMAIL", "").strip() or DEMO_EMAIL_DEFAULT

    missing = [
        name
        for name, value in [
            ("SUPABASE_URL", url),
            ("SUPABASE_SERVICE_ROLE_KEY", key),
            ("DEMO_PASSWORD", demo_password),
        ]
        if not value
    ]
    if missing:
        print(f"Missing environment variables: {', '.join(missing)}", file=sys.stderr)
        return 2
    if len(demo_password) < 6:
        print("DEMO_PASSWORD must be at least 6 characters.", file=sys.stderr)
        return 2

    sb = Supabase(url, key)
    removed = wipe_seed_users(sb)
    ids = seed(sb, demo_email, demo_password)
    print(f"Removed {removed} seeded users, created {len(ids)}. Demo login: {demo_email}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
