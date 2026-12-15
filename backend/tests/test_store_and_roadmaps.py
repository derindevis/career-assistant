from pathlib import Path

from backend.app.database import store
from backend.app.services.roadmaps import generate_roadmap


def test_sqlite_store_saves_and_reloads_session(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    user = store.create_user("test-user", "not-a-real-password-hash")
    session_id = store.ensure_session(user["id"], "test-session", selected_role="Python Developer (entry level)")
    store.save_job_match(session_id, "Python Developer (entry level)", {"match_percentage": 80})
    store.save_roadmap(session_id, {"role_title": "Python Developer (entry level)", "stages": []})

    session = store.get_session(user["id"], session_id)
    assert session is not None
    assert session["job_matches"][0]["result"]["match_percentage"] == 80
    assert len(session["roadmaps"]) == 1


def test_sessions_are_isolated_by_user(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    first = store.create_user("first-user", "hash")
    second = store.create_user("second-user", "hash")
    session_id = store.ensure_session(first["id"], "private-session")

    assert store.get_session(second["id"], session_id) is None
    assert store.list_sessions(second["id"]) == []


def test_roadmap_highlights_matching_skill_gaps() -> None:
    roadmap = generate_roadmap("Python Developer (entry level)", ["SQL", "Testing"])
    highlighted = {stage.topic for stage in roadmap.stages if stage.highlighted}
    assert highlighted == {"SQL", "Testing"}
