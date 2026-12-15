from unittest.mock import patch

from backend.app.agents.workflow import workflow


def test_workflow_routes_job_match_to_deterministic_node() -> None:
    result = workflow.invoke({
        "task_type": "job_match",
        "role_title": "Python Developer (entry level)",
        "resume_text": "Python FastAPI SQL Git pytest",
    })
    assert result["route"] == "job_match"
    assert result["result"]["match_percentage"] == 100


@patch("backend.app.agents.workflow.generate_text", return_value="Use SELECT with a WHERE clause.")
@patch("backend.app.agents.workflow.retrieve", return_value=[{"title": "SQL fundamentals", "topic": "sql", "content": "SELECT reads data. WHERE filters rows."}])
def test_workflow_routes_rag_query_and_returns_sources(mock_retrieve, mock_generate) -> None:
    result = workflow.invoke({"task_type": "rag_query", "query": "How do I filter rows?"})
    assert result["route"] == "rag_query"
    assert result["result"]["sources"] == ["SQL fundamentals"]
    assert "SELECT" in result["result"]["answer"]
    mock_retrieve.assert_called_once()
    mock_generate.assert_called_once()
