"""Bounded multi-step career plan creation built from verified roadmap templates."""

from __future__ import annotations

from pydantic import BaseModel, Field

from backend.app.services.roadmaps import generate_roadmap


class PlanTask(BaseModel):
    week: int = Field(ge=1, le=12)
    title: str
    objective: str
    practice: str
    status: str = "pending"


class CareerPlan(BaseModel):
    role_title: str
    weekly_hours: int = Field(ge=1, le=20)
    skill_gaps: list[str]
    tasks: list[PlanTask]
    explanation: str


def create_career_plan(role_title: str, skill_gaps: list[str], weekly_hours: int = 5) -> CareerPlan:
    """Plan → prioritise gaps → create bounded weekly tasks without external side effects."""
    roadmap = generate_roadmap(role_title, skill_gaps)
    tasks = [
        PlanTask(week=index + 1, title=stage.topic, objective=stage.objective, practice=stage.suggested_practice)
        for index, stage in enumerate(roadmap.stages[:8])
    ]
    return CareerPlan(
        role_title=role_title,
        weekly_hours=weekly_hours,
        skill_gaps=skill_gaps,
        tasks=tasks,
        explanation="This planner prioritises skill gaps, converts the roadmap into weekly tasks, and saves the plan for progress tracking. It does not apply to jobs or take external actions for you.",
    )
