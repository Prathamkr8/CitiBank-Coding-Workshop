"""Shared fixtures: the tests stub out the `db` module so they can run without Postgres."""

import sys
import types
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))

# Pre-register a stub `db` module so that `import db` inside handlers.py succeeds
# even when psycopg is not installed in the test environment.
if "db" not in sys.modules:
    stub = types.ModuleType("db")
    stub.ensure_schema = lambda: None
    stub.query = lambda *a, **kw: (None if kw.get("fetchone") else [])
    stub.execute = lambda *a, **kw: (None if kw.get("returning") else 0)
    sys.modules["db"] = stub


@pytest.fixture(autouse=True)
def stub_db(monkeypatch):
    """Ensure each test gets a fresh db stub with predictable behaviour."""
    import handlers
    import function

    fake = types.SimpleNamespace(
        ensure_schema=lambda: None,
        query=lambda *a, **kw: (None if kw.get("fetchone") else []),
        execute=lambda *a, **kw: (None if kw.get("returning") else 0),
    )
    monkeypatch.setattr(handlers, "db", fake)
    monkeypatch.setattr(function, "db", fake)
    yield fake


@pytest.fixture
def jwt_secret(monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "test-secret")
    import importlib
    import auth
    importlib.reload(auth)
    return auth
