"""Small SQLite store; application data stays local and is ignored by Git."""

from __future__ import annotations

import json
import sqlite3
import time
from pathlib import Path
from uuid import uuid4


DATABASE_PATH = Path(__file__).resolve().parents[3] / "data" / "app.db"


def _connection(database_path: Path | None = None) -> sqlite3.Connection:
    database_path = database_path or DATABASE_PATH
    database_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(database_path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.executescript(
        """
        CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, title TEXT NOT NULL, selected_role TEXT);
        CREATE TABLE IF NOT EXISTS resume_analyses (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, filename TEXT, summary_json TEXT NOT NULL, created_at INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions(id));
        CREATE TABLE IF NOT EXISTS job_matches (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, role_title TEXT NOT NULL, result_json TEXT NOT NULL, created_at INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions(id));
        CREATE TABLE IF NOT EXISTS interview_results (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL, score INTEGER NOT NULL, feedback_json TEXT NOT NULL, created_at INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions(id));
        CREATE TABLE IF NOT EXISTS roadmaps (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, roadmap_json TEXT NOT NULL, created_at INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions(id));
        """
    )
    return connection


def ensure_session(session_id: str | None, title: str = "Career practice session", selected_role: str | None = None) -> str:
    identifier = session_id or uuid4().hex
    with _connection() as connection:
        connection.execute(
            "INSERT OR IGNORE INTO sessions (id, created_at, title, selected_role) VALUES (?, ?, ?, ?)",
            (identifier, int(time.time()), title, selected_role),
        )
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


def _save(table: str, session_id: str, values: dict) -> None:
    record = {"id": uuid4().hex, "session_id": session_id, "created_at": int(time.time()), **values}
    columns = ", ".join(record)
    placeholders = ", ".join("?" for _ in record)
    with _connection() as connection:
        connection.execute(f"INSERT INTO {table} ({columns}) VALUES ({placeholders})", tuple(record.values()))


def list_sessions() -> list[dict]:
    with _connection() as connection:
        rows = connection.execute("SELECT id, created_at, title, selected_role FROM sessions ORDER BY created_at DESC").fetchall()
    return [dict(row) for row in rows]


def get_session(session_id: str) -> dict | None:
    with _connection() as connection:
        session = connection.execute("SELECT id, created_at, title, selected_role FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if session is None:
            return None
        result = dict(session)
        for table, key, json_key in [
            ("resume_analyses", "resume_analyses", "summary_json"),
            ("job_matches", "job_matches", "result_json"),
            ("interview_results", "interview_results", "feedback_json"),
            ("roadmaps", "roadmaps", "roadmap_json"),
        ]:
            rows = connection.execute(f"SELECT * FROM {table} WHERE session_id = ? ORDER BY created_at", (session_id,)).fetchall()
            records = [dict(row) for row in rows]
            for record in records:
                record["result"] = json.loads(record.pop(json_key))
            result[key] = records
    return result
