import pytest
from pydantic import ValidationError

from backend.app.services.interview_practice import InterviewEvaluation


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
