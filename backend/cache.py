"""Two cache layers for Yahoo data, which is slow and rate-limited.

1. Vercel CDN: `cached()` sets `Cache-Control: s-maxage=..., stale-while-revalidate=...`
   on good responses, so repeat requests for the same URL never reach Python.
   The browser still gets `max-age=0` (Vercel strips s-maxage), so a new deploy
   is picked up right away.
2. In-memory TTL cache per function instance: covers what the CDN misses (the
   first hit on each edge region, warm instances, local dev) and, for the bulk
   endpoints, caches each ticker on its own so different portfolios share work.

Error and fallback responses are never cached at either layer, so a Yahoo hiccup
doesn't stick around for hours.
"""

import functools
import inspect
import threading
import time
from collections import OrderedDict
from collections.abc import Callable
from typing import Any

from fastapi import Response

# (seconds fresh on the CDN / in memory, extra seconds the CDN may serve stale while refreshing)
PRICES = (60, 300)
NEWS = (600, 1800)
TECHNICALS = (900, 3600)
FUNDAMENTALS = (6 * 3600, 24 * 3600)
SEARCH = (24 * 3600, 24 * 3600)


class TTLCache:
    """Small thread-safe LRU cache with a per-entry expiry."""

    def __init__(self, maxsize: int = 1024):
        self.maxsize = maxsize
        self._data: OrderedDict[Any, tuple[float, Any]] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: Any) -> Any | None:
        with self._lock:
            item = self._data.get(key)
            if item is None:
                return None
            expires, value = item
            if expires < time.monotonic():
                del self._data[key]
                return None
            self._data.move_to_end(key)
            return value

    def set(self, key: Any, value: Any, ttl: float) -> None:
        with self._lock:
            self._data[key] = (time.monotonic() + ttl, value)
            self._data.move_to_end(key)
            while len(self._data) > self.maxsize:
                self._data.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._data.clear()


_cache = TTLCache()


def clear_caches() -> None:
    """Empty the in-memory cache (used by tests)."""
    _cache.clear()


def cache_get(namespace: str, key: Any) -> Any | None:
    return _cache.get((namespace, key))


def cache_set(namespace: str, key: Any, value: Any, ttl: float) -> None:
    _cache.set((namespace, key), value, ttl)


def cdn_header(policy: tuple[int, int]) -> str:
    fresh, stale = policy
    return f"public, max-age=0, s-maxage={fresh}, stale-while-revalidate={stale}"


def cached(
    policy: tuple[int, int],
    ok: Callable[[Any], bool] = lambda result: True,
    memory: bool = True,
):
    """Cache a sync route handler's result in memory and on the CDN.

    `ok(result)` decides whether a result is good enough to cache; error and
    fallback payloads should return False. With memory=False only the CDN header
    is set (for bulk handlers that cache per ticker themselves).
    """

    def decorator(fn):
        sig = inspect.signature(fn)
        response_param = inspect.Parameter(
            "_cache_response", inspect.Parameter.KEYWORD_ONLY, annotation=Response
        )

        @functools.wraps(fn)
        def wrapper(*args, _cache_response: Response, **kwargs):
            key = (fn.__module__, fn.__qualname__, args, tuple(sorted(kwargs.items())))
            result = _cache.get(key) if memory else None
            if result is None:
                result = fn(*args, **kwargs)
                good = ok(result)
                if good and memory:
                    _cache.set(key, result, policy[0])
            else:
                good = True
            if good:
                _cache_response.headers["Cache-Control"] = cdn_header(policy)
            return result

        # FastAPI reads the signature to build params; add the Response param
        # so the wrapper can set headers without touching every handler.
        wrapper.__signature__ = sig.replace(parameters=[*sig.parameters.values(), response_param])
        return wrapper

    return decorator
