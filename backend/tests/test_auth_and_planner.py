from pathlib import Path

import jwt
from fastapi.testclient import TestClient

from backend.app.database import store
from backend.app.security.auth import CurrentUser, create_access_token, hash_password, verify_password
from backend.app.services.career_planner import create_career_plan
from backend.app.settings import get_settings
from backend.app.main import app


def session_token(response) -> str:
    header = response.headers["set-cookie"]
    return header.split(";", 1)[0].split("=", 1)[1]


def test_password_hash_is_salted_and_verifiable() -> None:
    encoded = hash_password("a-long-enough-password")
    assert encoded.startswith("scrypt$")
    assert verify_password("a-long-enough-password", encoded)
    assert not verify_password("wrong-password", encoded)


def test_signed_token_can_be_created() -> None:
    token = create_access_token(CurrentUser(id="user-id", username="student"))
    assert token.count(".") == 2
    payload = jwt.decode(token, get_settings().secret_key, algorithms=["HS256"])
    assert payload["sub"] == "user-id"
    assert payload["username"] == "student"


def test_career_planner_creates_bounded_weekly_tasks() -> None:
    plan = create_career_plan("Python Developer (entry level)", ["SQL", "Testing"], weekly_hours=5)
    assert plan.tasks
    assert len(plan.tasks) <= 8
    assert any(task.title in {"SQL", "Testing"} for task in plan.tasks)


def test_api_requires_auth_and_isolates_session_data(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    first_client = TestClient(app)
    second_client = TestClient(app)
    assert first_client.get("/api/health").json()["status"] == "ok"
    assert first_client.get("/api/sessions").status_code == 401

    first = first_client.post("/api/auth/register", json={"username": "first-user", "password": "a-long-enough-password"})
    assert first.status_code == 201
    assert "access_token" not in first.json()
    cookie_header = first.headers["set-cookie"].lower()
    assert cookie_header.startswith("hermes_session=")
    assert "httponly" in cookie_header
    assert "samesite=lax" in cookie_header
    assert "path=/api" in cookie_header
    assert first_client.get("/api/sessions").status_code == 200
    assert first_client.get("/api/sessions").headers["x-content-type-options"] == "nosniff"

    plan = first_client.post("/api/planner/generate", json={"role_title": "Python Developer (entry level)", "skill_gaps": ["SQL"], "weekly_hours": 5})
    assert plan.status_code == 200
    session_id = first_client.get("/api/sessions").json()["sessions"][0]["id"]

    second = second_client.post("/api/auth/register", json={"username": "second-user", "password": "another-good-password"})
    assert second.status_code == 201
    assert second_client.get(f"/api/sessions/{session_id}").status_code == 404


def test_login_rejects_wrong_password_and_invalid_tokens(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    client = TestClient(app)
    created = client.post("/api/auth/register", json={"username": "login-user", "password": "a-long-enough-password"})
    assert created.status_code == 201

    wrong_password = client.post("/api/auth/login", json={"username": "login-user", "password": "definitely-the-wrong-password"})
    assert wrong_password.status_code == 401

    signed_in = client.post("/api/auth/login", json={"username": "login-user", "password": "a-long-enough-password"})
    assert signed_in.status_code == 200
    assert client.get("/api/auth/me").json()["username"] == "login-user"

    anonymous = TestClient(app)
    anonymous.cookies.set("hermes_session", "not.a.jwt")
    assert anonymous.get("/api/auth/me").status_code == 401
    anonymous.cookies.set("hermes_session", f"{session_token(created)}tampered")
    assert anonymous.get("/api/auth/me").status_code == 401


def test_logout_and_password_change_revoke_existing_tokens(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    client = TestClient(app)
    created = client.post("/api/auth/register", json={"username": "revoke-user", "password": "a-long-enough-password"})
    assert created.status_code == 201
    assert created.json()["expires_in"] > 0
    assert created.json()["expires_at"] > 0
    original_token = session_token(created)

    changed = client.post(
        "/api/auth/change-password",
        json={"current_password": "a-long-enough-password", "new_password": "a-brand-new-long-password"},
    )
    assert changed.status_code == 200
    assert client.get("/api/auth/me").status_code == 200
    stale_client = TestClient(app)
    stale_client.cookies.set("hermes_session", original_token)
    assert stale_client.get("/api/auth/me").status_code == 401

    assert client.post("/api/auth/login", json={"username": "revoke-user", "password": "a-long-enough-password"}).status_code == 401
    signed_in = client.post("/api/auth/login", json={"username": "revoke-user", "password": "a-brand-new-long-password"})
    assert signed_in.status_code == 200
    rotated_token = session_token(signed_in)

    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401
    stale_client.cookies.set("hermes_session", rotated_token)
    assert stale_client.get("/api/auth/me").status_code == 401


def test_weak_or_username_matching_passwords_are_rejected(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    client = TestClient(app)
    assert client.post("/api/auth/register", json={"username": "weak-user", "password": "password"}).status_code == 422
    assert client.post("/api/auth/register", json={"username": "weak-user", "password": "weak-user"}).status_code == 422


def test_duplicate_registration_does_not_confirm_account_exists(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    first_client = TestClient(app)
    assert first_client.post("/api/auth/register", json={"username": "dup-user", "password": "a-long-enough-password"}).status_code == 201
    duplicate = TestClient(app).post("/api/auth/register", json={"username": "dup-user", "password": "another-good-password"})
    assert duplicate.status_code == 409
    detail = duplicate.json()["detail"].lower()
    assert "already registered" not in detail
    assert "not available" in detail


def test_auth_rate_limit_blocks_repeated_login_failures(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    client = TestClient(app)
    assert client.post("/api/auth/register", json={"username": "limit-user", "password": "a-long-enough-password"}).status_code == 201
    for _ in range(7):
        assert client.post("/api/auth/login", json={"username": "limit-user", "password": "definitely-wrong-password"}).status_code == 401
    blocked = client.post("/api/auth/login", json={"username": "limit-user", "password": "a-long-enough-password"})
    assert blocked.status_code == 429
    assert blocked.headers["retry-after"].isdigit()
