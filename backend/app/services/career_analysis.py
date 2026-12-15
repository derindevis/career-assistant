"""Evidence-based resume analysis and transparent deterministic job matching."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from backend.app.services.ollama import OllamaResponseError, generate_json


class EvidenceItem(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category: str = Field(min_length=1, max_length=60)
    evidence: str = Field(min_length=1, max_length=220)


class ResumeAnalysis(BaseModel):
    summary: str = Field(min_length=1, max_length=700)
    skills: list[EvidenceItem] = Field(default_factory=list)
    education: list[EvidenceItem] = Field(default_factory=list)
    projects: list[EvidenceItem] = Field(default_factory=list)
    experience: list[EvidenceItem] = Field(default_factory=list)
    certifications: list[EvidenceItem] = Field(default_factory=list)
    strengths: list[EvidenceItem] = Field(default_factory=list)
    improvement_areas: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)


class MatchedSkill(BaseModel):
    name: str
    evidence: str


class JobMatch(BaseModel):
    role_title: str
    required_skills: list[str]
    matched_skills: list[MatchedSkill]
    missing_or_unverified_skills: list[str]
    match_percentage: int = Field(ge=0, le=100)
    scoring_explanation: str
    recommendations: list[str]


ROLE_REQUIREMENTS: dict[str, list[str]] = {
    "AI Engineer (entry level)": ["Python", "Machine Learning", "APIs", "Git", "SQL"],
    "Machine Learning Engineer (entry level)": ["Python", "Machine Learning", "Statistics", "SQL", "Git"],
    "Python Developer (entry level)": ["Python", "APIs", "SQL", "Git", "Testing"],
    "Data Analyst / Junior Data Scientist": ["Python", "SQL", "Statistics", "Data Visualization", "Excel"],
    "Junior Software Engineer": ["Programming", "Data Structures", "Git", "Testing", "SQL"],
    "Full-Stack Developer (entry level)": ["JavaScript", "HTML", "CSS", "APIs", "Git"],
}

SKILL_ALIASES: dict[str, tuple[str, ...]] = {
    "Python": ("python",),
    "Machine Learning": ("machine learning", "ml ", " scikit-learn", "tensorflow", "pytorch"),
    "APIs": ("api", "rest", "fastapi", "flask", "django"),
    "Git": ("git", "github", "gitlab"),
    "SQL": ("sql", "mysql", "postgresql", "sqlite"),
    "Statistics": ("statistics", "statistical", "probability"),
    "Testing": ("testing", "pytest", "unit test", "jest"),
    "Data Visualization": ("data visualization", "matplotlib", "seaborn", "power bi", "tableau"),
    "Excel": ("excel", "spreadsheet"),
    "Programming": ("programming", "software development"),
    "Data Structures": ("data structures", "algorithms", "algorithm"),
    "JavaScript": ("javascript", "typescript", "react", "node.js"),
    "HTML": ("html",),
    "CSS": ("css",),
}


def analyse_resume(resume_text: str) -> ResumeAnalysis:
    """Request one evidence-constrained analysis and make one repair attempt if needed."""
    prompt = _analysis_prompt(resume_text)
    schema = ResumeAnalysis.model_json_schema()
    try:
        return ResumeAnalysis.model_validate(generate_json(prompt=prompt, schema=schema))
    except (ValidationError, OllamaResponseError) as first_error:
        repair_prompt = (
            f"{prompt}\n\nYour prior result was invalid: {first_error}. Return only JSON conforming to the supplied schema. "
            "Never invent facts; use empty lists when the resume lacks evidence."
        )
        try:
            return ResumeAnalysis.model_validate(generate_json(prompt=prompt, schema=schema, retry_prompt=repair_prompt))
        except (ValidationError, OllamaResponseError) as second_error:
            raise OllamaResponseError("The local model could not produce a valid resume analysis after one retry.") from second_error


def match_role(*, resume_text: str, role_title: str, job_description: str | None = None) -> JobMatch:
    """Calculate a transparent match strictly from evidenced text and curated requirements."""
    required_skills = ROLE_REQUIREMENTS.get(role_title)
    if required_skills is None:
        if not job_description or not job_description.strip():
            raise ValueError("For a custom role, provide a job description containing required skills.")
        required_skills = _skills_from_job_description(job_description)
        if not required_skills:
            raise ValueError("No supported skill terms were found in the custom job description.")

    lower_resume = resume_text.lower()
    matches: list[MatchedSkill] = []
    missing: list[str] = []
    for skill in required_skills:
        evidence = _find_evidence(skill, lower_resume, resume_text)
        if evidence:
            matches.append(MatchedSkill(name=skill, evidence=evidence))
        else:
            missing.append(skill)

    score = round((len(matches) / len(required_skills)) * 100)
    return JobMatch(
        role_title=role_title,
        required_skills=required_skills,
        matched_skills=matches,
        missing_or_unverified_skills=missing,
        match_percentage=score,
        scoring_explanation=(
            f"{len(matches)} of {len(required_skills)} required skills were evidenced in the uploaded resume. "
            "This is a transparent skill-coverage estimate, not a hiring probability."
        ),
        recommendations=[f"Build or describe evidence for {skill}." for skill in missing],
    )


def _analysis_prompt(resume_text: str) -> str:
    return f"""Analyse the resume text below. Return only JSON matching the provided schema.
Rules: use only explicit resume evidence; do not invent skills, education, experience, achievements, dates, or credentials.
Each listed item must include a short exact or near-exact evidence phrase. Use empty lists when absent.
Improvement areas may identify information not evidenced, but must not make negative personal claims.

RESUME TEXT:
{resume_text[:12000]}
"""


def _skills_from_job_description(job_description: str) -> list[str]:
    haystack = job_description.lower()
    return [skill for skill, aliases in SKILL_ALIASES.items() if any(alias in haystack for alias in aliases)]


def _find_evidence(skill: str, lower_resume: str, original_resume: str) -> str | None:
    aliases = SKILL_ALIASES.get(skill, (skill.lower(),))
    for alias in aliases:
        position = lower_resume.find(alias)
        if position != -1:
            start = max(0, lower_resume.rfind("\n", 0, position) + 1)
            end = original_resume.find("\n", position)
            return original_resume[start : len(original_resume) if end == -1 else end].strip()[:220]
    return None
