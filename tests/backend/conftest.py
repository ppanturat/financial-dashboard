import pytest

from backend.cache import clear_caches


@pytest.fixture(autouse=True)
def _clear_caches():
    """Cached responses must never leak from one test into another."""
    clear_caches()
    yield
    clear_caches()
