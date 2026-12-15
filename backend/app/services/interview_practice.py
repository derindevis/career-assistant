"""Local Qwen-powered interview questions and rubric-based practice feedback."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, ValidationError, model_validator

from backend.app.services.career_analysis import ROLE_REQUIREMENTS, extract_resume_skills
from backend.app.services.ollama import OllamaResponseError, generate_json


Difficulty = Literal["Beginner", "Intermediate", "Advanced"]
Level = Literal["New to the field", "Experienced", "Senior", "Manager"]


class InterviewSetup(BaseModel):
    has_resume: bool
    skills: list[str] = Field(default_factory=list, max_length=8)
    roles: list[str] = Field(default_factory=list, max_length=3)


class InterviewQuestion(BaseModel):
    question: str = Field(min_length=8, max_length=600)
    topic: str = Field(min_length=1, max_length=100)
    expected_points: list[str] = Field(min_length=1, max_length=6)


class InterviewQuestions(BaseModel):
    role: str = Field(min_length=1, max_length=100)
    difficulty: Difficulty
    questions: list[InterviewQuestion] = Field(min_length=1, max_length=10)


class EvaluationRubric(BaseModel):
    technical_correctness: int = Field(ge=0, le=4)
    relevance: int = Field(ge=0, le=2)
    conceptual_understanding: int = Field(ge=0, le=2)
    completeness: int = Field(ge=0, le=2)


class InterviewEvaluation(BaseModel):
    score: int = Field(ge=0, le=10)
    rubric: EvaluationRubric
    strengths: list[str] = Field(default_factory=list, max_length=5)
    missing_concepts: list[str] = Field(default_factory=list, max_length=6)
    reference_answer_outline: list[str] = Field(min_length=1, max_length=6)
    improvements: list[str] = Field(default_factory=list, max_length=5)
    disclaimer: str = "AI-generated practice feedback; not an official hiring score."

    @model_validator(mode="after")
    def validate_total(self) -> "InterviewEvaluation":
        calculated_total = (
            self.rubric.technical_correctness
            + self.rubric.relevance
            + self.rubric.conceptual_understanding
            + self.rubric.completeness
        )
        if self.score != calculated_total:
            raise ValueError("Rubric component scores must sum to the total score.")
        return self


ShortFeedback = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=240)]


class InterviewEvaluationDraft(BaseModel):
    """Model output without a free-form total; the API derives that from validated marks."""

    rubric: EvaluationRubric
    strengths: list[ShortFeedback] = Field(default_factory=list, max_length=4)
    missing_concepts: list[ShortFeedback] = Field(max_length=6)
    reference_answer_outline: list[ShortFeedback] = Field(min_length=2, max_length=6)
    improvements: list[ShortFeedback] = Field(min_length=1, max_length=5)

    @model_validator(mode="after")
    def validate_missing_concepts(self) -> "InterviewEvaluationDraft":
        total = (
            self.rubric.technical_correctness
            + self.rubric.relevance
            + self.rubric.conceptual_understanding
            + self.rubric.completeness
        )
        if total < 10 and not self.missing_concepts:
            raise ValueError("Missing concepts must name at least one specific gap when the answer is not fully correct.")
        return self


def build_interview_setup(resume_text: str | None) -> InterviewSetup:
    """Suggest onboarding skills and roles deterministically from the active resume."""
    if not resume_text or not resume_text.strip():
        return InterviewSetup(has_resume=False)

    extracted = extract_resume_skills(resume_text)
    skills: list[str] = []
    seen: set[str] = set()
    for item in extracted:
        name = " ".join(item.name.split())
        key = name.lower()
        if not name or key in seen or len(name) > 40 or key in {"technical", "skills"}:
            continue
        seen.add(key)
        skills.append(name)
        if len(skills) >= 8:
            break

    known_names = {item.name.lower() for item in extracted} | {skill.lower() for skill in skills}
    ranked_roles = sorted(
        (
            (sum(1 for required in requirements if required.lower() in known_names), role)
            for role, requirements in ROLE_REQUIREMENTS.items()
        ),
        key=lambda item: -item[0],
    )
    roles = [role for overlap, role in ranked_roles if overlap > 0][:3]
    return InterviewSetup(has_resume=True, skills=skills, roles=roles)


def generate_questions(
    *,
    role: str,
    difficulty: Difficulty,
    count: int,
    skills: list[str] | None = None,
) -> InterviewQuestions:
    """Generate a bounded batch of practical technical questions with one repair attempt."""
    focus_skills: list[str] = []
    seen_skills: set[str] = set()
    for raw_skill in skills or []:
        name = " ".join(str(raw_skill).split())[:60]
        key = name.lower()
        if not name or key in seen_skills:
            continue
        seen_skills.add(key)
        focus_skills.append(name)
        if len(focus_skills) >= 10:
            break
    focus = (
        f"\nCandidate focus skills: {', '.join(focus_skills)}. "
        "Weave these skills into relevant questions where natural."
        if focus_skills
        else ""
    )
    prompt = f"""Generate exactly {count} technical interview practice questions for a {role} candidate.
Difficulty: {difficulty}. Return only JSON matching the schema.
Questions must be role-relevant, answerable without personal data, and not claim there is one hiring-standard answer.
For each question include 1–6 concise expected points. Do not generate behavioural, discriminatory, or trick questions.{focus}"""
    result = _validated_generation(
        InterviewQuestions,
        prompt,
        check=lambda candidate: len(candidate.questions) >= count,
        num_ctx=4096,
        num_predict=1200,
    )
    return InterviewQuestions(role=result.role, difficulty=result.difficulty, questions=result.questions[:count])


def evaluate_answer(
    *,
    role: str,
    question: str,
    answer: str,
    expected_points: list[str],
    level: Level | None = None,
) -> InterviewEvaluation:
    """Score one typed answer using the published 10-point practice rubric."""
    level_context = (
        f"Candidate level: {level}. Calibrate the depth and trade-offs you expect to that level.\n"
        if level
        else ""
    )
    prompt = f"""Evaluate this typed practice answer for a {role} interview question.
{level_context}Return only JSON matching the schema. This is practice feedback, not an assessment of the person's ability.
Do not reward confident wording when facts are wrong: check the code and reasoning step by step, including whether the code would actually run.
Rubric anchors (use these exact marks):
- technical_correctness /4: 4 fully correct and robust; 3 correct with a minor flaw; 2 significant bug or only partly correct; 1 mostly incorrect; 0 no correct technical content. Code that would crash or fails the core requirement must score 2 or lower.
- relevance /2: 2 directly answers the question; 1 partly relevant; 0 off-topic.
- conceptual_understanding /2: 2 shows correct understanding; 1 partial or shaky understanding; 0 wrong or absent.
- completeness /2: 2 covers every requested part and edge case; 1 misses a requirement or edge case; 0 misses most requirements.
Do not include a total score; the application calculates it from the four rubric marks.
Check the answer carefully before writing feedback:
- For code, mentally execute it: verify every variable is defined before use, every path returns correctly, and every requested edge case is handled.
- Only list a strength you can verify in the answer; never invent praise or claim behaviour the answer does not show.
Required feedback fields:
- strengths: 0–4 short items naming only what the answer explicitly does correctly; leave the list empty when there is no verifiable strength.
- missing_concepts: the exact bugs (such as an uninitialised variable, missing return, or unhandled edge case), incorrect concepts, or missing requirements; required whenever the answer is not fully correct.
- reference_answer_outline: 2–6 short plain-text steps under 200 characters each describing the correct approach; no code blocks or long explanations.
- improvements: 1–4 short, concrete next steps to improve the answer.

QUESTION: {question}
EXPECTED POINTS: {expected_points}
ANSWER: {answer[:8000]}"""
    draft = _validated_generation(InterviewEvaluationDraft, prompt, num_ctx=4096, num_predict=1200)
    score = (
        draft.rubric.technical_correctness
        + draft.rubric.relevance
        + draft.rubric.conceptual_understanding
        + draft.rubric.completeness
    )
    return InterviewEvaluation(
        score=score,
        rubric=draft.rubric,
        strengths=draft.strengths,
        missing_concepts=draft.missing_concepts,
        reference_answer_outline=draft.reference_answer_outline,
        improvements=draft.improvements,
    )


def _validated_generation(
    model_type: type[InterviewQuestions] | type[InterviewEvaluationDraft],
    prompt: str,
    check=None,
    **generation_options,
):
    schema = model_type.model_json_schema()
    try:
        raw_result = generate_json(prompt=prompt, schema=schema, **generation_options)
        result = model_type.model_validate(raw_result)
        if check is not None and not check(result):
            raise ValueError("The local model returned fewer interview questions than requested.")
        return result
    except (ValidationError, OllamaResponseError, ValueError) as first_error:
        repair_prompt = (
            f"{prompt}\n\nYour prior result was invalid: {first_error}. Return only valid JSON matching the schema. "
            "Follow all score bounds, requested question count, and required feedback fields exactly."
        )
        try:
            repaired = model_type.model_validate(
                generate_json(prompt=prompt, schema=schema, retry_prompt=repair_prompt, **generation_options)
            )
            if check is not None and not check(repaired):
                raise ValueError("The local model returned fewer interview questions than requested.")
            return repaired
        except (ValidationError, OllamaResponseError, ValueError) as second_error:
            raise OllamaResponseError("The local model could not produce valid interview output after one retry.") from second_error
