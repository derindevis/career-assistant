import sys
import types

import pytest

from backend.app.services import roadmap_ai
from backend.app.services.ollama import OllamaResponseError
from backend.app.services.roadmap_ai import build_roadmap
from backend.app.services.roadmaps import generate_roadmap


def draft_payload(topics: list[str]) -> dict:
    return {
        "stages": [
            {
                "topic": topic,
                "objective": f"Personalized objective for {topic}.",
                "key_concepts": [f"{topic} concept one", f"{topic} concept two", f"{topic} concept three"],
                "suggested_practice": f"Personalized {topic} practice task.",
                "deliverable": f"Personalized {topic} deliverable.",
                "estimated_time": "1 week",
                "sources": [],
            }
            for topic in topics
        ]
    }


def test_hybrid_roadmap_personalizes_and_filters_sources(monkeypatch) -> None:
    role = "Python Developer (entry level)"
    topics = [stage.topic for stage in generate_roadmap(role).stages]
    captured: dict[str, object] = {}

    monkeypatch.setattr(
        roadmap_ai,
        "_retrieve_context",
        lambda _query: [
            {"title": "Python interview fundamentals", "content": "Python notes."},
            {"title": "SQL fundamentals", "content": "SQL notes."},
        ],
    )

    def fake_generate_json(**kwargs):
        captured.update(kwargs)
        payload = draft_payload(topics)
        payload["stages"][0]["sources"] = ["Python interview fundamentals", "SQL fundamentals", "Not a real note"]
        payload["stages"][2]["sources"] = ["sql fundamentals"]
        return payload

    monkeypatch.setattr(roadmap_ai, "generate_json", fake_generate_json)
    roadmap = build_roadmap(role, ["SQL"], ["Python", "FastAPI"])

    assert roadmap.personalized is True
    assert [stage.topic for stage in roadmap.stages] == topics
    assert [stage.topic for stage in roadmap.stages if stage.highlighted] == ["SQL"]
    assert roadmap.stages[0].sources == ["Python interview fundamentals"]
    assert roadmap.stages[2].sources == ["SQL fundamentals"]
    assert all(stage.sources == [] for stage in roadmap.stages if stage.topic not in {"Python", "SQL"})
    assert roadmap.stages[0].objective == "Personalized objective for Python."
    assert captured["num_ctx"] == 4096
    assert captured["num_predict"] == 1600
    prompt = str(captured["prompt"])
    assert "Candidate current skills from resume: Python, FastAPI" in prompt
    assert "Focus gaps from latest job match: SQL" in prompt
    assert "SOURCE: Python interview fundamentals" in prompt


def test_hybrid_roadmap_falls_back_to_template_when_model_fails(monkeypatch) -> None:
    role = "Python Developer (entry level)"
    monkeypatch.setattr(roadmap_ai, "_retrieve_context", lambda _query: [])

    def failing_generate_json(**kwargs):
        raise OllamaResponseError("Local model returned malformed JSON.")

    monkeypatch.setattr(roadmap_ai, "generate_json", failing_generate_json)
    roadmap = build_roadmap(role, ["SQL"], ["Python"])

    base = generate_roadmap(role, ["SQL"])
    assert roadmap.personalized is False
    assert roadmap.model_dump() == base.model_dump()


def test_hybrid_roadmap_retries_when_topics_are_not_anchored(monkeypatch) -> None:
    role = "Python Developer (entry level)"
    topics = [stage.topic for stage in generate_roadmap(role).stages]
    calls = {"count": 0, "retry_prompt": ""}
    monkeypatch.setattr(roadmap_ai, "_retrieve_context", lambda _query: [])

    def fake_generate_json(**kwargs):
        calls["count"] += 1
        if calls["count"] == 1:
            return draft_payload(topics[:2] + ["Extra topic"])
        calls["retry_prompt"] = str(kwargs.get("retry_prompt", ""))
        return draft_payload(topics)

    monkeypatch.setattr(roadmap_ai, "generate_json", fake_generate_json)
    roadmap = build_roadmap(role, [], [])

    assert calls["count"] == 2
    assert "exactly one stage per required topic" in calls["retry_prompt"]
    assert roadmap.personalized is True
    assert [stage.topic for stage in roadmap.stages] == topics


def test_hybrid_roadmap_falls_back_when_topics_stay_invalid(monkeypatch) -> None:
    role = "Python Developer (entry level)"
    topics = [stage.topic for stage in generate_roadmap(role).stages]
    monkeypatch.setattr(roadmap_ai, "_retrieve_context", lambda _query: [])
    monkeypatch.setattr(roadmap_ai, "generate_json", lambda **kwargs: draft_payload(topics + ["Extra topic"]))

    roadmap = build_roadmap(role, [], [])

    assert roadmap.personalized is False
    assert roadmap.model_dump() == generate_roadmap(role, []).model_dump()


def test_retrieve_context_handles_knowledge_base_failure(monkeypatch) -> None:
    fake_module = types.ModuleType("backend.app.rag.knowledge")

    def failing_retrieve(*args, **kwargs):
        raise RuntimeError("Knowledge base unavailable.")

    fake_module.retrieve = failing_retrieve  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "backend.app.rag.knowledge", fake_module)
    assert roadmap_ai._retrieve_context("Python roadmap") == []


@pytest.mark.parametrize("bad_topic", ["", "x" * 101])
def test_roadmap_draft_rejects_invalid_topics(bad_topic: str) -> None:
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        roadmap_ai.RoadmapDraft.model_validate(draft_payload([bad_topic]))
