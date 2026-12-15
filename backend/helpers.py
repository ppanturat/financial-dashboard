"""Small helpers shared by the routers."""

# ── Sector normalisation ──────────────────────────────────────────────────────
SECTOR_MAP = {
    "Technology": "tech",
    "Communication Services": "comms",
    "Consumer Cyclical": "consumer",
    "Consumer Defensive": "consumer",
    "Financial Services": "finance",
    "Healthcare": "health",
    "Industrials": "industrial",
    "Basic Materials": "materials",
    "Real Estate": "realestate",
    "Energy": "energy",
    "Utilities": "utilities",
}


def normalise_sector(raw: str | None) -> str | None:
    if not raw:
        return None
    return SECTOR_MAP.get(raw, raw.lower().replace(" ", "_"))


# ── Helper: safe float ────────────────────────────────────────────────────────
def sf(val, decimals=4):
    """Return a rounded float or None, filtering out inf/nan."""
    try:
        if val is None:
            return None
        v = float(val)
        if v != v or abs(v) == float("inf"):
            return None
        return round(v, decimals)
    except (TypeError, ValueError):
        return None
