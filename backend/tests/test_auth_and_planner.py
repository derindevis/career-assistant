from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.database import store
from backend.app.security.auth import CurrentUser, create_access_token, hash_password, verify_password
from backend.app.services.career_planner import create_career_plan
from backend.app.main import app


def test_password_hash_is_salted_and_verifiable() -> None:
    encoded = hash_password("a-long-enough-password")
    assert encoded.startswith("scrypt$")
    assert verify_password("a-long-enough-password", encoded)
    assert not verify_password("wrong-password", encoded)


def test_signed_token_can_be_created() -> None:
    token = create_access_token(CurrentUser(id="user-id", username="student"))
    assert token.count(".") == 1


def test_career_planner_creates_bounded_weekly_tasks() -> None:
    plan = create_career_plan("Python Developer (entry level)", ["SQL", "Testing"], weekly_hours=5)
    assert plan.tasks
    assert len(plan.tasks) <= 8
    assert any(task.title in {"SQL", "Testing"} for task in plan.tasks)


def test_api_requires_auth_and_isolates_session_data(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    client = TestClient(app)
    assert client.get("/api/health").json()["status"] == "ok"
    assert client.get("/api/sessions").status_code == 401

    first = client.post("/api/auth/register", json={"username": "first-user", "password": "a-long-enough-password"})
    assert first.status_code == 201
    first_headers = {"Authorization": f"Bearer {first.json()['access_token']}"}
    assert client.get("/api/sessions", headers=first_headers).status_code == 200
    assert client.get("/api/sessions", headers=first_headers).headers["x-content-type-options"] == "nosniff"

    plan = client.post("/api/planner/generate", headers=first_headers, json={"role_title": "Python Developer (entry level)", "skill_gaps": ["SQL"], "weekly_hours": 5})
    assert plan.status_code == 200
    session_id = client.get("/api/sessions", headers=first_headers).json()["sessions"][0]["id"]

    second = client.post("/api/auth/register", json={"username": "second-user", "password": "another-good-password"})
    second_headers = {"Authorization": f"Bearer {second.json()['access_token']}"}
    assert client.get(f"/api/sessions/{session_id}", headers=second_headers).status_code == 404
