import pytest

from backend.app.services.career_analysis import ROLE_REQUIREMENTS, match_role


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


def test_approved_role_catalog_contains_all_required_roles() -> None:
    assert len(ROLE_REQUIREMENTS) == 6
