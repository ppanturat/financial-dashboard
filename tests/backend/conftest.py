import pytest  # noqa: F401

# shared fixtures for backend tests. a cache-clearing autouse fixture goes
# here once the API gains a cache, so cached responses never leak between tests.
