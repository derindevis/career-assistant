"""Local Qwen-powered interview questions and rubric-based practice feedback."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, ValidationError, model_validator

from backend.app.services.ollama import OllamaResponseError, generate_json


Difficulty = Literal["Beginner", "Intermediate", "Advanced"]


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


class InterviewEvaluationDraft(BaseModel):
    """Model output without a free-form total; the API derives that from validated marks."""

    rubric: EvaluationRubric
    strengths: list[str] = Field(default_factory=list, max_length=5)
    missing_concepts: list[str] = Field(default_factory=list, max_length=6)
    reference_answer_outline: list[str] = Field(min_length=1, max_length=6)
    improvements: list[str] = Field(default_factory=list, max_length=5)


def generate_questions(*, role: str, difficulty: Difficulty, count: int) -> InterviewQuestions:
    """Generate a bounded batch of practical technical questions with one repair attempt."""
    prompt = f"""Generate exactly {count} technical interview practice questions for an entry-level {role} candidate.
Difficulty: {difficulty}. Return only JSON matching the schema.
Questions must be role-relevant, answerable without personal data, and not claim there is one hiring-standard answer.
For each question include 1–6 concise expected points. Do not generate behavioural, discriminatory, or trick questions."""
    result = _validated_generation(InterviewQuestions, prompt)
    if len(result.questions) != count:
        raise OllamaResponseError("The local model did not return the requested number of interview questions.")
    return result


def evaluate_answer(*, role: str, question: str, answer: str, expected_points: list[str]) -> InterviewEvaluation:
    """Score one typed answer using the published 10-point practice rubric."""
    prompt = f"""Evaluate this typed practice answer for an entry-level {role} interview question.
Return only JSON matching the schema. This is practice feedback, not an assessment of the person's ability.
Do not reward confident wording when facts are wrong. Use this exact rubric: technical correctness /4, relevance /2,
conceptual understanding /2, completeness /2. Do not include a total score; the application calculates it from the four rubric marks.

QUESTION: {question}
EXPECTED POINTS: {expected_points}
ANSWER: {answer[:8000]}"""
    draft = _validated_generation(InterviewEvaluationDraft, prompt)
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
    model_type: type[InterviewQuestions] | type[InterviewEvaluationDraft], prompt: str
):
    schema = model_type.model_json_schema()
    try:
        raw_result = generate_json(prompt=prompt, schema=schema)
        return model_type.model_validate(raw_result)
    except (ValidationError, OllamaResponseError) as first_error:
        repair_prompt = (
            f"{prompt}\n\nYour prior result was invalid: {first_error}. Return only valid JSON matching the schema. "
            "Follow all score bounds exactly."
        )
        try:
            return model_type.model_validate(generate_json(prompt=prompt, schema=schema, retry_prompt=repair_prompt))
        except (ValidationError, OllamaResponseError) as second_error:
            raise OllamaResponseError("The local model could not produce valid interview output after one retry.") from second_error
