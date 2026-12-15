"""FastAPI entry point for the authenticated, deployable Career Assistant."""

from __future__ import annotations

import time
from pathlib import Path

from fastapi import Depends, FastAPI, File, HTTPException, Request, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.app.agents.workflow import TaskType, workflow
from backend.app.database.store import create_user, ensure_session, get_session, get_user_by_id, get_user_by_username, list_sessions, revoke_user_tokens, save_career_plan, save_interview_result, save_job_match, save_resume_analysis, save_roadmap, update_password
from backend.app.rag.knowledge import KnowledgeBaseError
from backend.app.security.auth import SESSION_COOKIE_NAME, TOKEN_TTL_SECONDS, CurrentUser, create_access_token, hash_password, require_user, validate_password_strength, verify_login_password, verify_password
from backend.app.security.rate_limit import check_rate_limit, enforce_rate_limit
from backend.app.services.career_analysis import ROLE_REQUIREMENTS, JobMatch, ResumeAnalysis, analyse_resume, extract_resume_skills, match_role
from backend.app.services.career_planner import CareerPlan
from backend.app.services.interview_practice import Difficulty, InterviewEvaluation, InterviewQuestions, InterviewSetup, Level, build_interview_setup, evaluate_answer, generate_questions
from backend.app.services.ollama import OllamaResponseError, OllamaUnavailableError, get_model_status
from backend.app.services.resume_upload import MAX_UPLOAD_BYTES, ResumeExtractionResult, ResumeUploadError, get_active_resume_text, process_resume_pdf
from backend.app.services.roadmap_ai import build_roadmap
from backend.app.services.roadmaps import Roadmap
from backend.app.settings import get_settings


settings = get_settings()
app = FastAPI(title="Hermes AI Career Assistant", version="0.2.0", description="Private, local-model career preparation service.")
app.add_middleware(CORSMiddleware, allow_origins=list(settings.allowed_origins), allow_credentials=True, allow_methods=["GET", "POST"], allow_headers=["Content-Type"])


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
    if settings.production:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


UPLOADS_DIRECTORY = settings.data_directory / "uploads"


class CredentialsRequest(BaseModel):
    username: str = Field(min_length=3, max_length=48, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)


class AuthResponse(BaseModel):
    username: str
    expires_in: int = TOKEN_TTL_SECONDS
    expires_at: int


class AccountResponse(BaseModel):
    username: str
    expires_at: int | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ResumeUploadResponse(BaseModel):
    filename: str
    extraction_status: str
    text_preview: str
    character_count: int
    message: str


class JobMatchRequest(BaseModel):
    role_title: str = Field(min_length=1, max_length=100)
    job_description: str | None = Field(default=None, max_length=12000)
    session_id: str | None = Field(default=None, max_length=64, pattern=r"^[a-f0-9-]+$")


class InterviewQuestionsRequest(BaseModel):
    role: str = Field(min_length=1, max_length=100)
    difficulty: Difficulty
    count: int = Field(default=5, ge=1, le=10)
    skills: list[str] = Field(default_factory=list, max_length=20)


class InterviewEvaluationRequest(BaseModel):
    role: str = Field(min_length=1, max_length=100)
    question: str = Field(min_length=8, max_length=600)
    answer: str = Field(min_length=1, max_length=8000)
    expected_points: list[str] = Field(min_length=1, max_length=6)
    level: Level | None = None
    session_id: str | None = Field(default=None, max_length=64, pattern=r"^[a-f0-9-]+$")


class ResumeAnalysisRequest(BaseModel):
    session_id: str | None = Field(default=None, max_length=64, pattern=r"^[a-f0-9-]+$")


class RoadmapRequest(BaseModel):
    role_title: str = Field(min_length=1, max_length=100)
    skill_gaps: list[str] = Field(default_factory=list, max_length=20)
    session_id: str | None = Field(default=None, max_length=64, pattern=r"^[a-f0-9-]+$")


class CareerPlanRequest(RoadmapRequest):
    weekly_hours: int = Field(default=5, ge=1, le=20)


class RagQueryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)


class WorkflowRequest(BaseModel):
    task_type: TaskType
    query: str | None = Field(default=None, max_length=2000)
    role_title: str | None = Field(default=None, max_length=100)
    job_description: str | None = Field(default=None, max_length=12000)
    skill_gaps: list[str] = Field(default_factory=list, max_length=20)
    weekly_hours: int = Field(default=5, ge=1, le=20)


def _client_identity(request: Request) -> str:
    return request.client.host if request.client else "unknown-client"


def _user_uploads(user: CurrentUser) -> Path:
    return UPLOADS_DIRECTORY / user.id


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=TOKEN_TTL_SECONDS,
        httponly=True,
        secure=settings.production,
        samesite="lax",
        path="/api",
    )


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/api",
        httponly=True,
        secure=settings.production,
        samesite="lax",
    )


def _auth_response(user: CurrentUser) -> AuthResponse:
    return AuthResponse(username=user.username, expires_in=TOKEN_TTL_SECONDS, expires_at=int(time.time()) + TOKEN_TTL_SECONDS)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "career-assistant-api"}


@app.post("/api/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(request: Request, credentials: CredentialsRequest, response: Response) -> AuthResponse:
    enforce_rate_limit(_client_identity(request), "auth")
    try:
        validate_password_strength(credentials.password, credentials.username)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    try:
        record = create_user(credentials.username, hash_password(credentials.password))
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
    user = CurrentUser(id=record["id"], username=record["username"], token_version=record.get("token_version", 0))
    _set_session_cookie(response, create_access_token(user))
    return _auth_response(user)


@app.post("/api/auth/login", response_model=AuthResponse)
def login(request: Request, credentials: CredentialsRequest, response: Response) -> AuthResponse:
    identity = _client_identity(request)
    check_rate_limit(identity, "auth")
    record = get_user_by_username(credentials.username)
    password_ok = verify_login_password(credentials.password, record["password_hash"] if record else None)
    if record is None or not password_ok:
        enforce_rate_limit(identity, "auth")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password.")
    user = CurrentUser(id=record["id"], username=record["username"], token_version=int(record.get("token_version", 0)))
    _set_session_cookie(response, create_access_token(user))
    return _auth_response(user)


@app.post("/api/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(user: CurrentUser = Depends(require_user)) -> Response:
    revoke_user_tokens(user.id)
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    _clear_session_cookie(response)
    return response


@app.post("/api/auth/change-password", response_model=AuthResponse)
def change_password(request: Request, payload: ChangePasswordRequest, response: Response, user: CurrentUser = Depends(require_user)) -> AuthResponse:
    enforce_rate_limit(user.id, "auth")
    record = get_user_by_id(user.id)
    if record is None or not verify_password(payload.current_password, record["password_hash"]):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")
    try:
        validate_password_strength(payload.new_password, user.username)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    if verify_password(payload.new_password, record["password_hash"]):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Choose a password that differs from your current password.")
    token_version = update_password(user.id, hash_password(payload.new_password))
    updated = CurrentUser(id=user.id, username=user.username, token_version=token_version)
    _set_session_cookie(response, create_access_token(updated))
    return _auth_response(updated)


@app.get("/api/auth/me", response_model=AccountResponse)
def current_account(user: CurrentUser = Depends(require_user)) -> AccountResponse:
    return AccountResponse(username=user.username, expires_at=user.expires_at)


@app.get("/api/health/llm")
def llm_health_check(user: CurrentUser = Depends(require_user)) -> dict[str, str | bool]:
    return get_model_status()


@app.post("/api/resume/upload", response_model=ResumeUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_resume(request: Request, file: UploadFile = File(...), user: CurrentUser = Depends(require_user)) -> ResumeUploadResponse:
    enforce_rate_limit(user.id, "upload")
    try:
        content = await file.read(MAX_UPLOAD_BYTES + 1)
        result: ResumeExtractionResult = process_resume_pdf(original_filename=file.filename, content_type=file.content_type, content=content, uploads_directory=_user_uploads(user))
    except ResumeUploadError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    finally:
        await file.close()
    return ResumeUploadResponse(**result.__dict__)


@app.post("/api/resume/analyze", response_model=ResumeAnalysis)
def analyze_resume(request: ResumeAnalysisRequest, user: CurrentUser = Depends(require_user)) -> ResumeAnalysis:
    enforce_rate_limit(user.id, "llm")
    try:
        analysis = analyse_resume(get_active_resume_text(_user_uploads(user)))
        session_id = ensure_session(user.id, request.session_id)
        save_resume_analysis(session_id, None, analysis.model_dump())
        return analysis
    except ResumeUploadError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    except PermissionError as error:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(error)) from error
    except OllamaUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except OllamaResponseError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error


@app.get("/api/jobs/roles")
def list_roles(user: CurrentUser = Depends(require_user)) -> dict[str, list[str]]:
    return {"roles": list(ROLE_REQUIREMENTS)}


@app.post("/api/jobs/match", response_model=JobMatch)
def job_match(request: JobMatchRequest, user: CurrentUser = Depends(require_user)) -> JobMatch:
    try:
        match = match_role(resume_text=get_active_resume_text(_user_uploads(user)), role_title=request.role_title, job_description=request.job_description)
        session_id = ensure_session(user.id, request.session_id, selected_role=request.role_title)
        save_job_match(session_id, request.role_title, match.model_dump())
        return match
    except (ResumeUploadError, ValueError, PermissionError) as error:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN if isinstance(error, PermissionError) else status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error


@app.get("/api/interview/setup", response_model=InterviewSetup)
def interview_setup(user: CurrentUser = Depends(require_user)) -> InterviewSetup:
    try:
        resume_text: str | None = get_active_resume_text(_user_uploads(user))
    except ResumeUploadError:
        resume_text = None
    return build_interview_setup(resume_text)


@app.post("/api/interview/questions", response_model=InterviewQuestions)
def interview_questions(request: InterviewQuestionsRequest, user: CurrentUser = Depends(require_user)) -> InterviewQuestions:
    enforce_rate_limit(user.id, "llm")
    try:
        return generate_questions(role=request.role, difficulty=request.difficulty, count=request.count, skills=request.skills)
    except OllamaUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except OllamaResponseError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error


@app.post("/api/interview/evaluate", response_model=InterviewEvaluation)
def interview_evaluate(request: InterviewEvaluationRequest, user: CurrentUser = Depends(require_user)) -> InterviewEvaluation:
    enforce_rate_limit(user.id, "llm")
    try:
        evaluation = evaluate_answer(role=request.role, question=request.question, answer=request.answer, expected_points=request.expected_points, level=request.level)
        session_id = ensure_session(user.id, request.session_id, selected_role=request.role)
        save_interview_result(session_id, request.question, request.answer, evaluation.score, evaluation.model_dump())
        return evaluation
    except PermissionError as error:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(error)) from error
    except OllamaUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except OllamaResponseError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error


@app.post("/api/rag/query")
def rag_query(request: RagQueryRequest, user: CurrentUser = Depends(require_user)) -> dict:
    enforce_rate_limit(user.id, "llm")
    try:
        return workflow.invoke({"task_type": "rag_query", "query": request.query})["result"]
    except (KnowledgeBaseError, ValueError) as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error
    except OllamaUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except OllamaResponseError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error


@app.post("/api/planner/generate", response_model=CareerPlan)
def planner_generate(request: CareerPlanRequest, user: CurrentUser = Depends(require_user)) -> CareerPlan:
    try:
        plan = workflow.invoke({"task_type": "career_plan", "role_title": request.role_title, "skill_gaps": request.skill_gaps, "weekly_hours": request.weekly_hours})["result"]
        session_id = ensure_session(user.id, request.session_id, selected_role=request.role_title)
        save_career_plan(session_id, plan)
        return CareerPlan.model_validate(plan)
    except (ValueError, PermissionError) as error:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN if isinstance(error, PermissionError) else status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error


@app.post("/api/workflow/run")
def run_workflow(request: WorkflowRequest, user: CurrentUser = Depends(require_user)) -> dict:
    enforce_rate_limit(user.id, "llm")
    try:
        state: dict = {"task_type": request.task_type, "skill_gaps": request.skill_gaps, "weekly_hours": request.weekly_hours}
        if request.task_type == "rag_query":
            if not request.query:
                raise ValueError("A query is required for the rag_query workflow.")
            state["query"] = request.query
        elif request.task_type == "job_match":
            if not request.role_title:
                raise ValueError("A role title is required for the job_match workflow.")
            state.update({"role_title": request.role_title, "job_description": request.job_description, "resume_text": get_active_resume_text(_user_uploads(user))})
        elif request.task_type == "career_plan":
            if not request.role_title:
                raise ValueError("A role title is required for the career_plan workflow.")
            state["role_title"] = request.role_title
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
def roadmap_generate(request: RoadmapRequest, user: CurrentUser = Depends(require_user)) -> Roadmap:
    enforce_rate_limit(user.id, "llm")
    try:
        resume_skills: list[str] = []
        try:
            resume_text: str | None = get_active_resume_text(_user_uploads(user))
        except ResumeUploadError:
            resume_text = None
        if resume_text:
            seen: set[str] = set()
            for item in extract_resume_skills(resume_text):
                name = " ".join(item.name.split())[:60]
                if name and name.lower() not in seen:
                    seen.add(name.lower())
                    resume_skills.append(name)
                if len(resume_skills) >= 12:
                    break
        roadmap = build_roadmap(request.role_title, request.skill_gaps, resume_skills)
        session_id = ensure_session(user.id, request.session_id, selected_role=request.role_title)
        save_roadmap(session_id, roadmap.model_dump())
        return roadmap
    except (ValueError, PermissionError) as error:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN if isinstance(error, PermissionError) else status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error


@app.get("/api/sessions")
def sessions(user: CurrentUser = Depends(require_user)) -> dict[str, list[dict]]:
    return {"sessions": list_sessions(user.id)}


@app.get("/api/sessions/{session_id}")
def session_detail(session_id: str, user: CurrentUser = Depends(require_user)) -> dict:
    session = get_session(user.id, session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    return session
