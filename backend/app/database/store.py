"""Small SQLite store; application data stays local and is ignored by Git."""

from __future__ import annotations

import json
import re
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator
from uuid import uuid4

from backend.app.settings import get_settings


DATABASE_PATH = get_settings().data_directory / "app.db"
_SAVABLE_TABLES = frozenset({"resume_analyses", "job_matches", "interview_results", "roadmaps", "career_plans"})
_IDENTIFIER = re.compile(r"^[a-z_]+$")


@contextmanager
def _connection(database_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    database_path = database_path or DATABASE_PATH
    database_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(database_path)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("PRAGMA foreign_keys = ON")
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL, token_version INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, title TEXT NOT NULL, selected_role TEXT, FOREIGN KEY(user_id) REFERENCES users(id));
            CREATE TABLE IF NOT EXISTS resume_analyses (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, filename TEXT, summary_json TEXT NOT NULL, created_at INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions(id));
            CREATE TABLE IF NOT EXISTS job_matches (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, role_title TEXT NOT NULL, result_json TEXT NOT NULL, created_at INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions(id));
            CREATE TABLE IF NOT EXISTS interview_results (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL, score INTEGER NOT NULL, feedback_json TEXT NOT NULL, created_at INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions(id));
            CREATE TABLE IF NOT EXISTS roadmaps (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, roadmap_json TEXT NOT NULL, created_at INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions(id));
            CREATE TABLE IF NOT EXISTS career_plans (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, plan_json TEXT NOT NULL, created_at INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions(id));
            """
        )
        _migrate_legacy_sessions(connection)
        _migrate_legacy_users(connection)
        yield connection
    except Exception:
        connection.rollback()
        raise
    else:
        connection.commit()
    finally:
        connection.close()


def _migrate_legacy_sessions(connection: sqlite3.Connection) -> None:
    """Keep pre-auth local databases valid while preventing anonymous data exposure."""
    columns = {row[1] for row in connection.execute("PRAGMA table_info(sessions)")}
    if "user_id" not in columns:
        connection.execute("ALTER TABLE sessions ADD COLUMN user_id TEXT")


def _migrate_legacy_users(connection: sqlite3.Connection) -> None:
    columns = {row[1] for row in connection.execute("PRAGMA table_info(users)")}
    if "token_version" not in columns:
        connection.execute("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0")


def create_user(username: str, password_hash: str) -> dict:
    user = {"id": uuid4().hex, "username": username, "password_hash": password_hash, "created_at": int(time.time())}
    try:
        with _connection() as connection:
            connection.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (:id, :username, :password_hash, :created_at)", user)
    except sqlite3.IntegrityError as error:
        raise ValueError("That username is not available. Choose a different username or sign in.") from error
    return {**user, "token_version": 0}


def get_user_by_username(username: str) -> dict | None:
    with _connection() as connection:
        row = connection.execute("SELECT id, username, password_hash, created_at, token_version FROM users WHERE username = ?", (username,)).fetchone()
    return dict(row) if row else None


def get_user_by_id(user_id: str) -> dict | None:
    with _connection() as connection:
        row = connection.execute("SELECT id, username, password_hash, created_at, token_version FROM users WHERE id = ?", (user_id,)).fetchone()
    return dict(row) if row else None


def revoke_user_tokens(user_id: str) -> int:
    """Invalidate every session token issued for the user so far."""
    with _connection() as connection:
        connection.execute("UPDATE users SET token_version = token_version + 1 WHERE id = ?", (user_id,))
        row = connection.execute("SELECT token_version FROM users WHERE id = ?", (user_id,)).fetchone()
    return int(row["token_version"]) if row else 0


def update_password(user_id: str, password_hash: str) -> int:
    """Replace the password hash and revoke existing tokens, returning the new token version."""
    with _connection() as connection:
        connection.execute("UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?", (password_hash, user_id))
        row = connection.execute("SELECT token_version FROM users WHERE id = ?", (user_id,)).fetchone()
    return int(row["token_version"]) if row else 0


def ensure_session(user_id: str, session_id: str | None, title: str = "Career practice session", selected_role: str | None = None) -> str:
    identifier = session_id or uuid4().hex
    with _connection() as connection:
        existing = connection.execute("SELECT user_id FROM sessions WHERE id = ?", (identifier,)).fetchone()
        if existing and existing["user_id"] != user_id:
            raise PermissionError("This session belongs to another user.")
        if not existing:
            connection.execute("INSERT INTO sessions (id, user_id, created_at, title, selected_role) VALUES (?, ?, ?, ?, ?)", (identifier, user_id, int(time.time()), title, selected_role))
        if selected_role:
            connection.execute("UPDATE sessions SET selected_role = ? WHERE id = ?", (selected_role, identifier))
    return identifier


def save_resume_analysis(session_id: str, filename: str | None, analysis: dict) -> None:
    _save("resume_analyses", session_id, {"filename": filename, "summary_json": json.dumps(analysis)})


def save_job_match(session_id: str, role_title: str, result: dict) -> None:
    _save("job_matches", session_id, {"role_title": role_title, "result_json": json.dumps(result)})


def save_interview_result(session_id: str, question: str, answer: str, score: int, feedback: dict) -> None:
    _save("interview_results", session_id, {"question": question, "answer": answer, "score": score, "feedback_json": json.dumps(feedback)})


def save_roadmap(session_id: str, roadmap: dict) -> None:
    _save("roadmaps", session_id, {"roadmap_json": json.dumps(roadmap)})


def save_career_plan(session_id: str, plan: dict) -> None:
    _save("career_plans", session_id, {"plan_json": json.dumps(plan)})


def _save(table: str, session_id: str, values: dict) -> None:
    if table not in _SAVABLE_TABLES:
        raise ValueError("Unknown table.")
    record = {"id": uuid4().hex, "session_id": session_id, "created_at": int(time.time()), **values}
    if not all(_IDENTIFIER.match(column) for column in record):
        raise ValueError("Invalid column name.")
    columns = ", ".join(record)
    placeholders = ", ".join("?" for _ in record)
    with _connection() as connection:
        connection.execute(f"INSERT INTO {table} ({columns}) VALUES ({placeholders})", tuple(record.values()))


def list_sessions(user_id: str) -> list[dict]:
    with _connection() as connection:
        rows = connection.execute("SELECT id, created_at, title, selected_role FROM sessions WHERE user_id = ? ORDER BY created_at DESC", (user_id,)).fetchall()
    return [dict(row) for row in rows]


def get_session(user_id: str, session_id: str) -> dict | None:
    with _connection() as connection:
        session = connection.execute("SELECT id, created_at, title, selected_role FROM sessions WHERE id = ? AND user_id = ?", (session_id, user_id)).fetchone()
        if session is None:
            return None
        result = dict(session)
        for table, key, json_key in [
            ("resume_analyses", "resume_analyses", "summary_json"),
            ("job_matches", "job_matches", "result_json"),
            ("interview_results", "interview_results", "feedback_json"),
            ("roadmaps", "roadmaps", "roadmap_json"),
            ("career_plans", "career_plans", "plan_json"),
        ]:
            rows = connection.execute(f"SELECT * FROM {table} WHERE session_id = ? ORDER BY created_at", (session_id,)).fetchall()
            records = [dict(row) for row in rows]
            for record in records:
                record["result"] = json.loads(record.pop(json_key))
            result[key] = records
    return result
