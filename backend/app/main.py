"""FastAPI application entry point for the local Career Assistant."""

from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.app.services.career_analysis import (
    ROLE_REQUIREMENTS,
    JobMatch,
    ResumeAnalysis,
    analyse_resume,
    match_role,
)
from backend.app.services.ollama import OllamaResponseError, OllamaUnavailableError, get_model_status
from backend.app.services.interview_practice import (
    Difficulty,
    InterviewEvaluation,
    InterviewQuestions,
    evaluate_answer,
    generate_questions,
)
from backend.app.agents.workflow import TaskType, workflow
from backend.app.rag.knowledge import KnowledgeBaseError
from backend.app.database.store import (
    ensure_session, get_session, list_sessions, save_interview_result, save_job_match,
    save_resume_analysis, save_roadmap,
)
from backend.app.services.roadmaps import Roadmap, generate_roadmap
from backend.app.services.resume_upload import (
    MAX_UPLOAD_BYTES,
    ResumeExtractionResult,
    ResumeUploadError,
    get_active_resume_text,
    process_resume_pdf,
)


app = FastAPI(
    title="Autonomous AI Career Assistant",
    version="0.1.0",
    description="Local-first career preparation service.",
)

# During development the browser communicates only with this local Vite server.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

UPLOADS_DIRECTORY = Path(__file__).resolve().parents[2] / "data" / "uploads"


class ResumeUploadResponse(BaseModel):
    filename: str
    extraction_status: str
    text_preview: str
    character_count: int
    message: str


class JobMatchRequest(BaseModel):
    role_title: str = Field(min_length=1, max_length=100)
    job_description: str | None = Field(default=None, max_length=12000)
    session_id: str | None = Field(default=None, max_length=64)


class InterviewQuestionsRequest(BaseModel):
    role: str = Field(min_length=1, max_length=100)
    difficulty: Difficulty
    count: int = Field(default=5, ge=1, le=10)


class InterviewEvaluationRequest(BaseModel):
    role: str = Field(min_length=1, max_length=100)
    question: str = Field(min_length=8, max_length=600)
    answer: str = Field(min_length=1, max_length=8000)
    expected_points: list[str] = Field(min_length=1, max_length=6)
    session_id: str | None = Field(default=None, max_length=64)


class ResumeAnalysisRequest(BaseModel):
    session_id: str | None = Field(default=None, max_length=64)


class RoadmapRequest(BaseModel):
    role_title: str = Field(min_length=1, max_length=100)
    skill_gaps: list[str] = Field(default_factory=list, max_length=20)
    session_id: str | None = Field(default=None, max_length=64)


class RagQueryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)


class WorkflowRequest(BaseModel):
    task_type: TaskType
    query: str | None = Field(default=None, max_length=2000)
    role_title: str | None = Field(default=None, max_length=100)
    job_description: str | None = Field(default=None, max_length=12000)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Return the minimal Day 1 backend readiness signal."""
    return {"status": "ok", "service": "career-assistant-api"}


@app.get("/api/health/llm")
def llm_health_check() -> dict[str, str | bool]:
    """Return readiness for the sole approved local Qwen model."""
    return get_model_status()


@app.post("/api/resume/upload", response_model=ResumeUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_resume(file: UploadFile = File(...)) -> ResumeUploadResponse:
    """Store one validated local PDF and return a limited extraction preview."""
    try:
        content = await file.read(MAX_UPLOAD_BYTES + 1)
        result: ResumeExtractionResult = process_resume_pdf(
            original_filename=file.filename,
            content_type=file.content_type,
            content=content,
            uploads_directory=UPLOADS_DIRECTORY,
        )
    except ResumeUploadError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    finally:
        await file.close()

    return ResumeUploadResponse(**result.__dict__)


@app.post("/api/resume/analyze", response_model=ResumeAnalysis)
def analyze_resume(request: ResumeAnalysisRequest) -> ResumeAnalysis:
    """Analyse the active text-based resume through the local Qwen service."""
    try:
        analysis = analyse_resume(get_active_resume_text(UPLOADS_DIRECTORY))
        session_id = ensure_session(request.session_id)
        save_resume_analysis(session_id, None, analysis.model_dump())
        return analysis
    except ResumeUploadError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    except OllamaUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except OllamaResponseError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error


@app.get("/api/jobs/roles")
def list_roles() -> dict[str, list[str]]:
    return {"roles": list(ROLE_REQUIREMENTS)}


@app.post("/api/jobs/match", response_model=JobMatch)
def job_match(request: JobMatchRequest) -> JobMatch:
    """Match the active resume using deterministic role-skill coverage."""
    try:
        match = match_role(
            resume_text=get_active_resume_text(UPLOADS_DIRECTORY),
            role_title=request.role_title,
            job_description=request.job_description,
        )
        session_id = ensure_session(request.session_id, selected_role=request.role_title)
        save_job_match(session_id, request.role_title, match.model_dump())
        return match
    except ResumeUploadError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error


@app.post("/api/interview/questions", response_model=InterviewQuestions)
def interview_questions(request: InterviewQuestionsRequest) -> InterviewQuestions:
    try:
        return generate_questions(role=request.role, difficulty=request.difficulty, count=request.count)
    except OllamaUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except OllamaResponseError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error


@app.post("/api/interview/evaluate", response_model=InterviewEvaluation)
def interview_evaluate(request: InterviewEvaluationRequest) -> InterviewEvaluation:
    try:
        evaluation = evaluate_answer(
            role=request.role,
            question=request.question,
            answer=request.answer,
            expected_points=request.expected_points,
        )
        session_id = ensure_session(request.session_id, selected_role=request.role)
        save_interview_result(session_id, request.question, request.answer, evaluation.score, evaluation.model_dump())
        return evaluation
    except OllamaUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except OllamaResponseError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error


@app.post("/api/rag/query")
def rag_query(request: RagQueryRequest) -> dict:
    """Use the real LangGraph retrieval path for a local knowledge-base answer."""
    try:
        result = workflow.invoke({"task_type": "rag_query", "query": request.query})
        return result["result"]
    except (KnowledgeBaseError, ValueError) as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    except OllamaUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except OllamaResponseError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error


@app.post("/api/workflow/run")
def run_workflow(request: WorkflowRequest) -> dict:
    """Execute the bounded LangGraph workflow using one of its real conditional routes."""
    try:
        state: dict = {"task_type": request.task_type}
        if request.task_type == "rag_query":
            if not request.query:
                raise ValueError("A query is required for the rag_query workflow.")
            state["query"] = request.query
        if request.task_type == "job_match":
            if not request.role_title:
                raise ValueError("A role title is required for the job_match workflow.")
            state.update({"role_title": request.role_title, "job_description": request.job_description, "resume_text": get_active_resume_text(UPLOADS_DIRECTORY)})
        result = workflow.invoke(state)
        return {"route": result["route"], "status": result["status"], "result": result["result"]}
    except ResumeUploadError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    except (KnowledgeBaseError, ValueError) as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    except OllamaUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except OllamaResponseError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error


@app.post("/api/roadmap/generate", response_model=Roadmap)
def roadmap_generate(request: RoadmapRequest) -> Roadmap:
    try:
        roadmap = generate_roadmap(request.role_title, request.skill_gaps)
        session_id = ensure_session(request.session_id, selected_role=request.role_title)
        save_roadmap(session_id, roadmap.model_dump())
        return roadmap
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error


@app.get("/api/sessions")
def sessions() -> dict[str, list[dict]]:
    return {"sessions": list_sessions()}


@app.get("/api/sessions/{session_id}")
def session_detail(session_id: str) -> dict:
    session = get_session(session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    return session
