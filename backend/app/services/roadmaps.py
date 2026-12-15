"""Editable, template-led roadmaps for supported entry-level roles."""

from __future__ import annotations

from pydantic import BaseModel, Field

from backend.app.services.career_analysis import ROLE_REQUIREMENTS


class RoadmapStage(BaseModel):
    topic: str
    objective: str
    suggested_practice: str
    highlighted: bool = False
    complete: bool = False


class Roadmap(BaseModel):
    role_title: str
    stages: list[RoadmapStage] = Field(min_length=1)
    note: str


def generate_roadmap(role_title: str, skill_gaps: list[str] | None = None) -> Roadmap:
    required = ROLE_REQUIREMENTS.get(role_title)
    if required is None:
        raise ValueError("Choose one of the supported roadmap roles.")
    gaps = {gap.lower() for gap in (skill_gaps or [])}
    stages = [
        RoadmapStage(topic=skill, objective=f"Build entry-level evidence for {skill}.", suggested_practice=_practice(skill), highlighted=skill.lower() in gaps)
        for skill in required
    ]
    return Roadmap(role_title=role_title, stages=stages, note="This is an editable template sequence. Highlighted topics reflect missing or unverified skills, not a hiring decision.")


def _practice(skill: str) -> str:
    practices = {
        "Python": "Implement a small command-line or API feature and write unit tests.",
        "SQL": "Write SELECT, JOIN, GROUP BY, and filtering queries against a sample dataset.",
        "Git": "Use branches, meaningful commits, and a concise README for a small project.",
        "APIs": "Build and document a small REST endpoint with input validation.",
        "Testing": "Add normal and edge-case automated tests to a small project.",
    }
    return practices.get(skill, f"Create a focused mini-project or study note that demonstrates {skill}.")
