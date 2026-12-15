import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.app import main as main_module
from backend.app.database import store
from backend.app.services import interview_practice
from backend.app.services.interview_practice import InterviewEvaluation
from backend.app.services.resume_upload import ResumeUploadError


def evaluation_payload() -> dict:
    return {
        "score": 7,
        "rubric": {"technical_correctness": 3, "relevance": 2, "conceptual_understanding": 1, "completeness": 1},
        "strengths": ["Relevant example"],
        "missing_concepts": ["Error handling"],
        "reference_answer_outline": ["Define the concept", "Give a concise example"],
        "improvements": ["Explain trade-offs"],
        "disclaimer": "AI-generated practice feedback; not an official hiring score.",
    }


def test_evaluation_accepts_valid_rubric_total() -> None:
    evaluation = InterviewEvaluation.model_validate(evaluation_payload())
    assert evaluation.score == 7


def test_evaluation_rejects_mismatched_total() -> None:
    payload = evaluation_payload()
    payload["score"] = 8
    with pytest.raises(ValidationError, match="sum to the total"):
        InterviewEvaluation.model_validate(payload)


def test_evaluation_rejects_out_of_range_component() -> None:
    payload = evaluation_payload()
    payload["rubric"]["technical_correctness"] = 5
    with pytest.raises(ValidationError):
        InterviewEvaluation.model_validate(payload)


def draft_payload() -> dict:
    return {
        "rubric": {"technical_correctness": 2, "relevance": 2, "conceptual_understanding": 1, "completeness": 1},
        "strengths": ["Checks that the input is a list"],
        "missing_concepts": ["squared_list is appended to before it is initialised"],
        "reference_answer_outline": ["Create an empty result list", "Square each integer and append it", "Return the result list"],
        "improvements": ["Initialise squared_list before the loop"],
    }


def test_evaluate_answer_builds_total_and_keeps_feedback(monkeypatch) -> None:
    monkeypatch.setattr(interview_practice, "generate_json", lambda **kwargs: draft_payload())
    result = interview_practice.evaluate_answer(
        role="Python Developer (entry level)",
        question="Design a function that squares every integer in a list.",
        answer="def square_integers(items): ...",
        expected_points=["Handle edge cases"],
    )
    assert result.score == 6
    assert result.missing_concepts == ["squared_list is appended to before it is initialised"]
    assert result.improvements == ["Initialise squared_list before the loop"]


def test_evaluate_answer_repairs_missing_feedback_fields(monkeypatch) -> None:
    calls = {"count": 0, "retry_prompt": ""}

    def fake_generate_json(**kwargs):
        calls["count"] += 1
        if calls["count"] == 1:
            payload = draft_payload()
            payload["missing_concepts"] = []
            return payload
        calls["retry_prompt"] = kwargs.get("retry_prompt", "")
        return draft_payload()

    monkeypatch.setattr(interview_practice, "generate_json", fake_generate_json)
    result = interview_practice.evaluate_answer(
        role="Python Developer (entry level)",
        question="Design a function that squares every integer in a list.",
        answer="def square_integers(items): ...",
        expected_points=["Handle edge cases"],
    )
    assert calls["count"] == 2
    assert "Missing concepts must name at least one specific gap" in calls["retry_prompt"]
    assert result.missing_concepts


def test_evaluation_draft_allows_empty_strengths() -> None:
    draft = interview_practice.InterviewEvaluationDraft.model_validate({**draft_payload(), "strengths": []})
    assert draft.strengths == []


def test_evaluation_draft_rejects_empty_required_feedback() -> None:
    with pytest.raises(ValidationError):
        interview_practice.InterviewEvaluationDraft.model_validate(
            {**draft_payload(), "improvements": []}
        )


def test_evaluate_answer_includes_candidate_level(monkeypatch) -> None:
    captured: dict[str, str] = {}

    def fake_generate_json(**kwargs):
        captured["prompt"] = kwargs["prompt"]
        return draft_payload()

    monkeypatch.setattr(interview_practice, "generate_json", fake_generate_json)
    interview_practice.evaluate_answer(
        role="Python Developer",
        question="Design a function that squares every integer in a list.",
        answer="def square_integers(items): ...",
        expected_points=["Handle edge cases"],
        level="Senior",
    )
    assert "Candidate level: Senior." in captured["prompt"]
    assert "entry-level" not in captured["prompt"]


def questions_payload(count: int) -> dict:
    return {
        "role": "Python Developer (entry level)",
        "difficulty": "Beginner",
        "questions": [
            {"question": f"Explain Python concept number {index} clearly.", "topic": "Python", "expected_points": ["Accuracy"]}
            for index in range(count)
        ],
    }


def test_generate_questions_trims_extra_questions(monkeypatch) -> None:
    monkeypatch.setattr(interview_practice, "generate_json", lambda **kwargs: questions_payload(3))
    result = interview_practice.generate_questions(role="Python Developer (entry level)", difficulty="Beginner", count=2)
    assert len(result.questions) == 2


def test_build_interview_setup_suggests_roles_and_skills() -> None:
    setup = interview_practice.build_interview_setup("Skills: Python, FastAPI, SQL, Git, pytest")
    assert setup.has_resume is True
    assert "Python" in setup.skills
    assert "Python Developer (entry level)" in setup.roles
    assert len(setup.roles) <= 3


def test_build_interview_setup_without_resume_is_empty() -> None:
    assert interview_practice.build_interview_setup(None).model_dump() == {"has_resume": False, "skills": [], "roles": []}
    assert interview_practice.build_interview_setup("   ").has_resume is False


def test_generate_questions_includes_focus_skills(monkeypatch) -> None:
    captured: dict[str, str] = {}

    def fake_generate_json(**kwargs):
        captured["prompt"] = kwargs["prompt"]
        return questions_payload(1)

    monkeypatch.setattr(interview_practice, "generate_json", fake_generate_json)
    interview_practice.generate_questions(
        role="Python Developer (entry level)",
        difficulty="Beginner",
        count=1,
        skills=["Python", "SQL", "Python"],
    )
    assert "Candidate focus skills: Python, SQL." in captured["prompt"]


def test_interview_setup_endpoint_reads_active_resume(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(store, "DATABASE_PATH", tmp_path / "app.db")
    client = TestClient(main_module.app)
    created = client.post("/api/auth/register", json={"username": "interview-user", "password": "a-long-enough-password"})
    assert created.status_code == 201

    monkeypatch.setattr(
        main_module,
        "get_active_resume_text",
        lambda _directory: (_ for _ in ()).throw(ResumeUploadError("Upload a resume first.")),
    )
    assert client.get("/api/interview/setup").json() == {"has_resume": False, "skills": [], "roles": []}

    monkeypatch.setattr(
        main_module,
        "get_active_resume_text",
        lambda _directory: "Skills: Python, FastAPI, SQL, Git, pytest",
    )
    payload = client.get("/api/interview/setup").json()
    assert payload["has_resume"] is True
    assert "Python" in payload["skills"]
    assert "Python Developer (entry level)" in payload["roles"]


def test_generate_questions_repairs_short_batch(monkeypatch) -> None:
    calls = {"count": 0}

    def fake_generate_json(**kwargs):
        calls["count"] += 1
        return questions_payload(1) if calls["count"] == 1 else questions_payload(2)

    monkeypatch.setattr(interview_practice, "generate_json", fake_generate_json)
    result = interview_practice.generate_questions(role="Python Developer (entry level)", difficulty="Beginner", count=2)
    assert len(result.questions) == 2
    assert calls["count"] == 2


def test_generate_questions_sets_a_larger_generation_budget(monkeypatch) -> None:
    captured: dict[str, object] = {}

    def fake_generate_json(**kwargs):
        captured.update(kwargs)
        return questions_payload(1)

    monkeypatch.setattr(interview_practice, "generate_json", fake_generate_json)
    interview_practice.generate_questions(role="Python Developer (entry level)", difficulty="Beginner", count=1)
    assert captured["num_ctx"] == 4096
    assert captured["num_predict"] == 1200


def test_questions_request_accepts_twenty_skills_and_rejects_more() -> None:
    skills = [f"Skill {index}" for index in range(20)]
    request = main_module.InterviewQuestionsRequest(role="Python Developer", difficulty="Beginner", count=5, skills=skills)
    assert len(request.skills) == 20
    with pytest.raises(ValidationError):
        main_module.InterviewQuestionsRequest(
            role="Python Developer", difficulty="Beginner", count=5, skills=[f"Skill {index}" for index in range(21)]
        )


def test_evaluation_request_accepts_level() -> None:
    request = main_module.InterviewEvaluationRequest(
        role="Python Developer",
        question="Explain how Python lists work internally.",
        answer="Lists are dynamic arrays.",
        expected_points=["Dynamic arrays"],
        level="Experienced",
    )
    assert request.level == "Experienced"
