"""A small, real LangGraph router for retrieval and deterministic role matching."""

from __future__ import annotations

from typing import Literal, TypedDict

from langgraph.graph import END, START, StateGraph

from backend.app.rag.knowledge import retrieve
from backend.app.services.career_analysis import match_role
from backend.app.services.ollama import generate_text
from backend.app.services.career_planner import create_career_plan


TaskType = Literal["rag_query", "job_match", "career_plan"]


class WorkflowState(TypedDict, total=False):
    task_type: TaskType
    query: str
    role_title: str
    job_description: str
    resume_text: str
    skill_gaps: list[str]
    weekly_hours: int
    retrieved_context: list[dict[str, str]]
    result: dict
    status: str
    error: str
    route: str


def route_task(state: WorkflowState) -> str:
    return state["task_type"]


def retrieve_context(state: WorkflowState) -> WorkflowState:
    sources = retrieve(state["query"])
    if not sources:
        return {"retrieved_context": [], "result": {"answer": "The local knowledge base did not contain supporting material for that question.", "sources": []}, "status": "complete", "route": "rag_query"}
    context = "\n\n".join(f"SOURCE: {source['title']}\n{source['content']}" for source in sources)
    answer = generate_text(
        prompt=(
            "Answer the question using only the local context below. If it is insufficient, say so. "
            "Do not cite sources that are not provided. Keep the answer concise.\n\n"
            f"QUESTION: {state['query']}\n\nLOCAL CONTEXT:\n{context}"
        ),
        max_tokens=260,
    )
    return {"retrieved_context": sources, "result": {"answer": answer, "sources": [source["title"] for source in sources]}, "status": "complete", "route": "rag_query"}


def match_job(state: WorkflowState) -> WorkflowState:
    match = match_role(resume_text=state["resume_text"], role_title=state["role_title"], job_description=state.get("job_description"))
    return {"result": match.model_dump(), "status": "complete", "route": "job_match"}


def plan_career(state: WorkflowState) -> WorkflowState:
    plan = create_career_plan(state["role_title"], state.get("skill_gaps", []), state.get("weekly_hours", 5))
    return {"result": plan.model_dump(), "status": "complete", "route": "career_plan"}


def build_workflow():
    graph = StateGraph(WorkflowState)
    graph.add_node("router", lambda state: {"status": "routing"})
    graph.add_node("retrieve_context", retrieve_context)
    graph.add_node("match_job", match_job)
    graph.add_node("plan_career", plan_career)
    graph.add_edge(START, "router")
    graph.add_conditional_edges("router", route_task, {"rag_query": "retrieve_context", "job_match": "match_job", "career_plan": "plan_career"})
    graph.add_edge("retrieve_context", END)
    graph.add_edge("match_job", END)
    graph.add_edge("plan_career", END)
    return graph.compile()


workflow = build_workflow()
