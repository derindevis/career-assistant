"""Hybrid roadmap creator: deterministic template skeleton plus optional local Qwen and RAG enrichment."""

from __future__ import annotations

import re
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, ValidationError

from backend.app.services.ollama import OllamaResponseError, generate_json
from backend.app.services.roadmaps import Roadmap, RoadmapStage, generate_roadmap

ShortLine = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=240)]
TopicText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class RoadmapStageDraft(BaseModel):
    topic: TopicText
    objective: ShortLine
    key_concepts: list[ShortLine] = Field(min_length=3, max_length=5)
    suggested_practice: ShortLine
    deliverable: ShortLine
    estimated_time: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
    sources: list[TopicText] = Field(default_factory=list, max_length=4)


class RoadmapDraft(BaseModel):
    stages: list[RoadmapStageDraft] = Field(min_length=1, max_length=8)


def build_roadmap(
    role_title: str,
    skill_gaps: list[str] | None = None,
    resume_skills: list[str] | None = None,
) -> Roadmap:
    """Build the template roadmap, then enrich it with local Qwen and local notes when available.

    Any model, validation, or retrieval problem falls back to the deterministic template so the
    endpoint always returns a usable roadmap.
    """
    base = generate_roadmap(role_title, skill_gaps)
    try:
        return _enrich(base, resume_skills=resume_skills or [], skill_gaps=skill_gaps or [])
    except Exception:
        return base


def _retrieve_context(query: str) -> list[dict[str, str]]:
    try:
        from backend.app.rag.knowledge import retrieve

        return retrieve(query, top_k=3)
    except Exception:
        return []


def _enrich(base: Roadmap, *, resume_skills: list[str], skill_gaps: list[str]) -> Roadmap:
    required_topics = [stage.topic for stage in base.stages]
    context = _retrieve_context(_retrieval_query(base, skill_gaps))
    context_by_title: dict[str, tuple[str, str]] = {}
    for item in context:
        title = " ".join(str(item.get("title", "")).split())
        key = title.lower()
        if title and key not in context_by_title:
            context_by_title[key] = (title, str(item.get("content", "")))
    prompt = _build_prompt(base, required_topics, resume_skills, skill_gaps, context)
    draft = _validated_roadmap_draft(prompt, required_topics)
    by_topic = {stage.topic.strip().lower(): stage for stage in draft.stages}

    stages: list[RoadmapStage] = []
    for stage in base.stages:
        enriched = by_topic[stage.topic.strip().lower()]
        sources: list[str] = []
        seen_sources: set[str] = set()
        for raw_source in enriched.sources:
            key = raw_source.strip().lower()
            entry = context_by_title.get(key)
            if entry is None or key in seen_sources:
                continue
            if not _source_supports_stage(stage.topic, entry[0], entry[1]):
                continue
            seen_sources.add(key)
            sources.append(entry[0])
        stages.append(
            RoadmapStage(
                topic=stage.topic,
                objective=enriched.objective,
                key_concepts=enriched.key_concepts,
                suggested_practice=enriched.suggested_practice,
                deliverable=enriched.deliverable,
                estimated_time=enriched.estimated_time,
                highlighted=stage.highlighted,
                complete=stage.complete,
                sources=sources,
            )
        )
    return Roadmap(
        role_title=base.role_title,
        stages=stages,
        note=(
            "Personalized with local Qwen from your resume skills, latest job-match gaps, and local notes. "
            "Work through the stages in order; highlighted stages are focus gaps, not a hiring decision."
        ),
        personalized=True,
    )


def _retrieval_query(base: Roadmap, skill_gaps: list[str]) -> str:
    focus = [stage.topic for stage in base.stages if stage.highlighted] or skill_gaps[:3] or [stage.topic for stage in base.stages[:2]]
    return f"{base.role_title} {' '.join(focus)} learning practice roadmap"


def _source_supports_stage(topic: str, title: str, content: str) -> bool:
    """Only keep a citation when the note actually mentions the stage topic."""
    haystack = f"{title} {content}".lower()
    tokens: list[str] = []
    for raw in re.findall(r"[a-z0-9]+", topic.lower()):
        if len(raw) <= 2:
            continue
        tokens.append(raw)
        if raw.endswith("s") and len(raw) > 3:
            tokens.append(raw[:-1])
    return not tokens or any(token in haystack for token in tokens)


def _build_prompt(
    base: Roadmap,
    required_topics: list[str],
    resume_skills: list[str],
    skill_gaps: list[str],
    context: list[dict[str, str]],
) -> str:
    outline = "\n".join(
        f"- {stage.topic} | objective: {stage.objective} | practice: {stage.suggested_practice} | "
        f"deliverable: {stage.deliverable} | estimated_time: {stage.estimated_time}"
        for stage in base.stages
    )
    skills_text = ", ".join(resume_skills) if resume_skills else "No resume skills were detected."
    gaps_text = ", ".join(skill_gaps) if skill_gaps else "None recorded from the latest job match."
    context_text = (
        "\n\n".join(f"SOURCE: {item.get('title', '')}\n{item.get('content', '')}" for item in context)
        if context
        else "No local context was retrieved."
    )
    return f"""Improve this career roadmap for a {base.role_title} candidate.
Required stages (use these exact topic names once each, in this order): {", ".join(required_topics)}.
Candidate current skills from resume: {skills_text}.
Focus gaps from latest job match: {gaps_text}.

Base template stages:
{outline}

Local context from the career notes database:
{context_text}

Rewrite each stage to be more specific and practical while keeping the base template's facts.
Return only JSON matching the schema.
Rules:
- Include exactly one entry per required stage, using the exact topic names.
- objective under 240 characters; 3-5 concise key_concepts; suggested_practice and deliverable concrete and short; estimated_time like "1-2 weeks".
- Personalize practice and portfolio ideas using the candidate's current skills and gaps where relevant, without claiming skills the candidate does not have.
- sources may list only source titles shown above that support that stage; otherwise leave it empty.
- Do not add new stage topics, and do not remove required ones."""


def _validated_roadmap_draft(prompt: str, required_topics: list[str]) -> RoadmapDraft:
    schema = RoadmapDraft.model_json_schema()

    def ensure_topics(candidate: RoadmapDraft) -> None:
        topics = [stage.topic.strip().lower() for stage in candidate.stages]
        required = [topic.strip().lower() for topic in required_topics]
        if len(topics) != len(required) or len(set(topics)) != len(topics) or set(topics) != set(required):
            raise ValueError("Include exactly one stage for each required topic, using the exact topic names.")

    try:
        raw_result = generate_json(prompt=prompt, schema=schema, num_ctx=4096, num_predict=1600)
        draft = RoadmapDraft.model_validate(raw_result)
        ensure_topics(draft)
        return draft
    except (ValidationError, OllamaResponseError, ValueError) as first_error:
        repair_prompt = (
            f"{prompt}\n\nYour prior result was invalid: {first_error}. "
            "Return only valid JSON matching the schema with exactly one stage per required topic."
        )
        try:
            repaired = RoadmapDraft.model_validate(
                generate_json(prompt=prompt, schema=schema, retry_prompt=repair_prompt, num_ctx=4096, num_predict=1600)
            )
            ensure_topics(repaired)
            return repaired
        except (ValidationError, OllamaResponseError, ValueError) as second_error:
            raise OllamaResponseError("The local model could not produce a valid roadmap after one retry.") from second_error
