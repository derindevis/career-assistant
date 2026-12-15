"""Small SQLite-backed sliding-window limiter for abuse-prone endpoints.

Events are stored next to the application database so limits survive restarts, stay
bounded (expired rows are pruned), and are shared by multiple worker processes on
the same volume. A horizontally scaled service should replace it with Redis.
"""

from __future__ import annotations

import sqlite3
import time
from contextlib import closing

from fastapi import HTTPException, status

from backend.app.database import store


_limits = {"auth": (8, 60), "llm": (12, 60), "upload": (8, 60)}


def _connection() -> sqlite3.Connection:
    database_path = store.DATABASE_PATH
    database_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(database_path, timeout=10)
    connection.execute(
        "CREATE TABLE IF NOT EXISTS rate_limit_events (identity TEXT NOT NULL, category TEXT NOT NULL, created_at REAL NOT NULL)"
    )
    connection.execute(
        "CREATE INDEX IF NOT EXISTS idx_rate_limit_lookup ON rate_limit_events (category, identity, created_at)"
    )
    return connection


def _consume(identity: str, category: str, *, record: bool) -> None:
    limit, window = _limits[category]
    now = time.time()
    longest_window = max(length for _, length in _limits.values())
    with closing(_connection()) as connection:
        connection.execute("BEGIN IMMEDIATE")
        connection.execute("DELETE FROM rate_limit_events WHERE created_at <= ?", (now - longest_window,))
        rows = connection.execute(
            "SELECT created_at FROM rate_limit_events WHERE category = ? AND identity = ? AND created_at > ? ORDER BY created_at",
            (category, identity, now - window),
        ).fetchall()
        if len(rows) >= limit:
            retry_after = max(1, int(window - (now - rows[0][0])))
            connection.rollback()
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please try again shortly.",
                headers={"Retry-After": str(retry_after)},
            )
        if record:
            connection.execute(
                "INSERT INTO rate_limit_events (identity, category, created_at) VALUES (?, ?, ?)",
                (identity, category, now),
            )
        connection.commit()


def check_rate_limit(identity: str, category: str) -> None:
    """Raise 429 when the bucket is full without consuming an attempt."""
    _consume(identity, category, record=False)


def enforce_rate_limit(identity: str, category: str) -> None:
    """Raise 429 when the bucket is full, otherwise record one attempt."""
    _consume(identity, category, record=True)
