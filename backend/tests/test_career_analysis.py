import pytest

from backend.app.services import career_analysis
from backend.app.services.career_analysis import ROLE_REQUIREMENTS, extract_resume_skills, match_role


def test_job_match_is_deterministic_and_evidence_based() -> None:
    result = match_role(
        resume_text="Skills: Python, FastAPI, GitHub. Built REST API tests with pytest.",
        role_title="Python Developer (entry level)",
    )

    assert result.match_percentage == 80
    assert [item.name for item in result.matched_skills] == ["Python", "APIs", "Git", "Testing"]
    assert result.missing_or_unverified_skills == ["SQL"]
    assert "4 of 5" in result.scoring_explanation


def test_custom_role_uses_only_supported_job_description_skills() -> None:
    result = match_role(
        resume_text="Projects: Python API using FastAPI and Git.",
        role_title="Platform Intern",
        job_description="Need Python, REST APIs, Git, and SQL.",
    )

    assert result.required_skills == ["Python", "APIs", "Git", "SQL"]
    assert result.match_percentage == 75
    assert result.missing_or_unverified_skills == ["SQL"]


def test_custom_role_requires_a_job_description() -> None:
    with pytest.raises(ValueError, match="provide a job description"):
        match_role(resume_text="Python", role_title="Custom role")


def test_custom_role_recognises_creative_skills_from_title_and_description() -> None:
    result = match_role(
        resume_text="Skills: video editing, content creation, social media.",
        role_title="Video Editor",
        job_description="editing videos for content creation",
    )

    assert result.required_skills == ["Video Editing", "Content Creation"]
    assert result.matched_skills
    assert result.match_percentage == 100


def test_custom_role_rejects_descriptions_without_supported_skills() -> None:
    with pytest.raises(ValueError, match="No supported skill terms"):
        match_role(resume_text="Python", role_title="Artist", job_description="paint and draw")


def test_approved_role_catalog_contains_all_required_roles() -> None:
    assert len(ROLE_REQUIREMENTS) == 6


def test_skill_aliases_do_not_match_inside_unrelated_words() -> None:
    result = match_role(
        resume_text="Digital marketing intern at Capital Restaurants; interested in statistics.",
        role_title="Full-Stack Developer (entry level)",
    )
    assert result.matched_skills == []
    assert result.match_percentage == 0


def test_alias_matching_accepts_plural_forms() -> None:
    result = match_role(
        resume_text="Built REST APIs and wrote unit tests with pytest.",
        role_title="Python Developer (entry level)",
    )
    matched = {item.name for item in result.matched_skills}
    assert {"APIs", "Testing"} <= matched


def test_extract_resume_skills_uses_aliases_and_skills_section() -> None:
    resume = (
        "SUMMARY\nAI & ML undergraduate\n"
        "SKILL SET\n"
        "Programming Languages: Python\n"
        "AI/ML & Agentic Systems: LangGraph, YOLOv8, Gemini API\n"
        "EDUCATION\nB.Tech in AI & ML\n"
    )
    skills = extract_resume_skills(resume)
    names = {item.name for item in skills}
    assert {"Python", "LangGraph", "YOLOv8", "Gemini API"} <= names
    assert all(item.evidence for item in skills)
    assert len({item.name.lower() for item in skills}) == len(skills)


def test_analyse_resume_merges_deterministic_skills_with_narrative(monkeypatch) -> None:
    def fake_generate_json(**kwargs):
        assert kwargs["num_ctx"] == career_analysis.ANALYSIS_NUM_CTX
        assert kwargs["num_predict"] == career_analysis.ANALYSIS_NUM_PREDICT
        return {
            "summary": "Entry-level developer with Python and agentic AI project experience.",
            "strengths": ["Clear project focus"],
            "improvement_areas": ["Quantify project impact"],
            "missing_information": ["Work experience dates"],
        }

    monkeypatch.setattr(career_analysis, "generate_json", fake_generate_json)
    analysis = career_analysis.analyse_resume("SKILL SET\nProgramming Languages: Python\nAI/ML & Agentic Systems: LangGraph\n")
    assert analysis.summary.startswith("Entry-level")
    assert {item.name for item in analysis.skills} >= {"Python", "LangGraph"}
    assert analysis.improvement_areas == ["Quantify project impact"]
    assert [item.name for item in analysis.strengths] == ["Clear project focus"]


def test_analyse_resume_retries_when_model_returns_empty_improvements(monkeypatch) -> None:
    calls: list[str | None] = []

    def fake_generate_json(**kwargs):
        calls.append(kwargs.get("retry_prompt"))
        if len(calls) == 1:
            return {"summary": "A concise candidate summary.", "strengths": [], "improvement_areas": [], "missing_information": []}
        return {"summary": "A concise candidate summary.", "strengths": [], "improvement_areas": ["Add measurable outcomes"], "missing_information": []}

    monkeypatch.setattr(career_analysis, "generate_json", fake_generate_json)
    analysis = career_analysis.analyse_resume("SKILL SET\nProgramming Languages: Python\n")
    assert len(calls) == 2
    assert calls[1] is not None
    assert analysis.improvement_areas == ["Add measurable outcomes"]
