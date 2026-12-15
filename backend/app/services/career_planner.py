"""Bounded multi-step career plan creation built from verified roadmap templates."""

from __future__ import annotations

from pydantic import BaseModel, Field

from backend.app.services.roadmaps import RoadmapStage, generate_roadmap

MAX_PLAN_WEEKS = 12


class PlanTask(BaseModel):
    week: int = Field(ge=1, le=MAX_PLAN_WEEKS)
    title: str
    focus: str = ""
    objective: str
    practice: str
    deliverable: str = ""
    study_hours: int = Field(default=5, ge=1, le=20)
    focus_gap: bool = False
    status: str = "pending"


class CareerPlan(BaseModel):
    role_title: str
    weekly_hours: int = Field(ge=1, le=20)
    skill_gaps: list[str]
    tasks: list[PlanTask]
    total_weeks: int = Field(default=0, ge=0, le=MAX_PLAN_WEEKS)
    focus_topics: list[str] = Field(default_factory=list)
    explanation: str


def create_career_plan(role_title: str, skill_gaps: list[str], weekly_hours: int = 5) -> CareerPlan:
    """Plan -> prioritise gaps -> create bounded week-by-week tasks without external side effects."""
    roadmap = generate_roadmap(role_title, skill_gaps)
    gaps = _clean_gaps(skill_gaps)
    gap_keys = {gap.lower() for gap in gaps}
    known_topics = {stage.topic.lower() for stage in roadmap.stages}

    priority = [stage for stage in roadmap.stages if stage.highlighted or stage.topic.lower() in gap_keys]
    remaining = [stage for stage in roadmap.stages if stage not in priority]
    extra_gaps = [_extra_gap_stage(gap) for gap in gaps if gap.lower() not in known_topics]
    ordered_stages = priority + extra_gaps + remaining

    two_week_stages = weekly_hours <= 3
    tasks: list[PlanTask] = []
    week = 1
    for stage in ordered_stages:
        if week > MAX_PLAN_WEEKS:
            break
        if two_week_stages:
            for task in _two_week_tasks(stage, weekly_hours, focus_gap=stage.highlighted or stage.topic.lower() in gap_keys):
                if week > MAX_PLAN_WEEKS:
                    break
                tasks.append(task.model_copy(update={"week": week}))
                week += 1
        else:
            tasks.append(
                PlanTask(
                    week=week,
                    title=stage.topic,
                    focus="Learn and apply",
                    objective=stage.objective,
                    practice=stage.suggested_practice,
                    deliverable=stage.deliverable,
                    study_hours=weekly_hours,
                    focus_gap=stage.highlighted or stage.topic.lower() in gap_keys,
                )
            )
            week += 1

    focus_topics: list[str] = []
    for task in tasks:
        if task.focus_gap and task.title not in focus_topics:
            focus_topics.append(task.title)
    explanation = (
        f"Planned {len(tasks)} week{'s' if len(tasks) != 1 else ''} for {role_title} at {weekly_hours} study "
        f"hour{'s' if weekly_hours != 1 else ''} per week. "
        "Focus gaps are scheduled first, followed by the remaining role skills; lower weekly hours spread each topic over two weeks. "
        "The plan is saved for progress tracking and does not apply to jobs or take external actions for you."
    )
    return CareerPlan(
        role_title=role_title,
        weekly_hours=weekly_hours,
        skill_gaps=gaps,
        tasks=tasks,
        total_weeks=len(tasks),
        focus_topics=focus_topics,
        explanation=explanation,
    )


def _clean_gaps(skill_gaps: list[str] | None) -> list[str]:
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw_gap in skill_gaps or []:
        gap = " ".join(str(raw_gap).split())[:80]
        key = gap.lower()
        if not gap or key in seen:
            continue
        seen.add(key)
        cleaned.append(gap)
    return cleaned


def _extra_gap_stage(gap: str) -> RoadmapStage:
    return RoadmapStage(
        topic=gap,
        objective=f"Build practical evidence for {gap} and explain how it is used in real projects.",
        key_concepts=[
            f"Core concepts of {gap}",
            f"Common tools and workflows for {gap}",
            f"How {gap} is used in a real project",
        ],
        suggested_practice=f"Create a focused mini-project or study notes that demonstrate {gap} and its trade-offs.",
        deliverable=f"A small project or documented study note that shows {gap}.",
        estimated_time="1-2 weeks",
        highlighted=True,
    )


def _two_week_tasks(stage: RoadmapStage, weekly_hours: int, *, focus_gap: bool) -> list[PlanTask]:
    concepts = stage.key_concepts or [
        f"Core concepts of {stage.topic}",
        f"Common tools for {stage.topic}",
    ]
    first_half = concepts[: max(1, len(concepts) // 2)]
    return [
        PlanTask(
            week=1,
            title=stage.topic,
            focus="Learn the core concepts",
            objective=f"Understand the fundamentals of {stage.topic}: {', '.join(first_half)}.",
            practice=f"Write short notes and small exercises for {stage.topic} covering: {', '.join(first_half)}.",
            deliverable=f"Study notes for {stage.topic} with a worked example for each concept.",
            study_hours=weekly_hours,
            focus_gap=focus_gap,
        ),
        PlanTask(
            week=1,
            title=stage.topic,
            focus="Apply and build evidence",
            objective=stage.objective,
            practice=stage.suggested_practice,
            deliverable=stage.deliverable,
            study_hours=weekly_hours,
            focus_gap=focus_gap,
        ),
    ]
