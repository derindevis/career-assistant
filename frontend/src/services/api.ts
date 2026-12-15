const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

export type HealthResponse = { status: string; service: string }
export type AuthResponse = { username: string; expires_in: number; expires_at: number }
export type AccountResponse = { username: string; expires_at: number | null }
export type ResumeUploadResponse = { filename: string; extraction_status: 'extracted' | 'empty_or_scanned'; text_preview: string; character_count: number; message: string }
export type ModelHealthResponse = { available: boolean; model: string; message: string }
export type EvidenceItem = { name: string; category: string; evidence: string }
export type ResumeAnalysisResponse = { summary: string; skills: EvidenceItem[]; education: EvidenceItem[]; projects: EvidenceItem[]; experience: EvidenceItem[]; certifications: EvidenceItem[]; strengths: EvidenceItem[]; improvement_areas: string[]; missing_information: string[] }
export type JobMatchResponse = { role_title: string; required_skills: string[]; matched_skills: { name: string; evidence: string }[]; missing_or_unverified_skills: string[]; match_percentage: number; scoring_explanation: string; recommendations: string[] }
export type InterviewQuestion = { question: string; topic: string; expected_points: string[] }
export type InterviewQuestionsResponse = { role: string; difficulty: 'Beginner' | 'Intermediate' | 'Advanced'; questions: InterviewQuestion[] }
export type InterviewSetupResponse = { has_resume: boolean; skills: string[]; roles: string[] }
export type InterviewEvaluationResponse = { score: number; rubric: { technical_correctness: number; relevance: number; conceptual_understanding: number; completeness: number }; strengths: string[]; missing_concepts: string[]; reference_answer_outline: string[]; improvements: string[]; disclaimer: string }
export type RagResponse = { answer: string; sources: string[] }
export type RoadmapResponse = { role_title: string; stages: { topic: string; objective: string; key_concepts: string[]; suggested_practice: string; deliverable: string; estimated_time: string; highlighted: boolean; complete: boolean; sources: string[] }[]; note: string; personalized: boolean }
export type CareerPlanResponse = { role_title: string; weekly_hours: number; skill_gaps: string[]; tasks: { week: number; title: string; focus: string; objective: string; practice: string; deliverable: string; study_hours: number; focus_gap: boolean; status: string }[]; total_weeks: number; focus_topics: string[]; explanation: string }
export type SessionSummary = { id: string; created_at: number; title: string; selected_role: string | null }
export type SessionDetail = SessionSummary & { resume_analyses: unknown[]; job_matches: unknown[]; interview_results: unknown[]; roadmaps: unknown[]; career_plans: unknown[] }

export const AUTH_EXPIRED_EVENT = 'hermes:auth-expired'
type ApiErrorBody = { detail?: string | (string | { msg?: string })[] }

function errorDetail(body: ApiErrorBody | null, fallback: string) {
  const detail = body?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const messages = detail.map((item) => (typeof item === 'string' ? item : item?.msg) ?? '').map((message) => message.replace(/^Value error, /, '')).filter(Boolean)
    if (messages.length > 0) return messages.join('. ')
  }
  return fallback
}

async function readJson<T>(response: Response, authenticated = true): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => null) as ApiErrorBody | null
    if (response.status === 401 && authenticated) window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
    throw new Error(errorDetail(body, `Request failed with status ${response.status}`))
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

async function requestJson<T>(path: string, options: RequestInit = {}, authenticated = true): Promise<T> {
  return readJson<T>(await fetch(`${API_BASE_URL}${path}`, { ...options, credentials: 'include' }), authenticated)
}

export async function getBackendHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return readJson<HealthResponse>(await fetch(`${API_BASE_URL}/api/health`, { signal, credentials: 'include' }), false)
}
export async function register(username: string, password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) }, false)
}
export async function login(username: string, password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) }, false)
}
export async function logout(): Promise<void> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 3000)
  try {
    await fetch(`${API_BASE_URL}/api/auth/logout`, { method: 'POST', credentials: 'include', signal: controller.signal })
  } catch {
    // Best-effort revocation; the HttpOnly cookie is cleared by the server response.
  } finally {
    window.clearTimeout(timer)
  }
}
export async function changePassword(current_password: string, new_password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/change-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current_password, new_password }) })
}
export const getCurrentUser = (notifyExpiry = true) => requestJson<AccountResponse>('/api/auth/me', {}, notifyExpiry)
export async function uploadResume(file: File): Promise<ResumeUploadResponse> {
  const formData = new FormData()
  formData.append('file', file)
  return readJson<ResumeUploadResponse>(await fetch(`${API_BASE_URL}/api/resume/upload`, { method: 'POST', credentials: 'include', body: formData }))
}
export const getModelHealth = () => requestJson<ModelHealthResponse>('/api/health/llm')
export const analyseResume = (session_id: string) => requestJson<ResumeAnalysisResponse>('/api/resume/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id }) })
export const getRoles = async () => (await requestJson<{ roles: string[] }>('/api/jobs/roles')).roles
export const matchJob = (role_title: string, job_description: string | undefined, session_id: string) => requestJson<JobMatchResponse>('/api/jobs/match', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role_title, job_description: job_description || null, session_id }) })
export const getInterviewSetup = () => requestJson<InterviewSetupResponse>('/api/interview/setup')
export const generateInterviewQuestions = (role: string, difficulty: string, count: number, skills: string[] = []) => requestJson<InterviewQuestionsResponse>('/api/interview/questions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role, difficulty, count, skills }) })
export const evaluateInterviewAnswer = (role: string, question: InterviewQuestion, answer: string, session_id: string, level?: string) => requestJson<InterviewEvaluationResponse>('/api/interview/evaluate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role, question: question.question, expected_points: question.expected_points, answer, level, session_id }) })
export const queryKnowledgeBase = (query: string) => requestJson<RagResponse>('/api/rag/query', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) })
export const generateRoadmap = (role_title: string, skill_gaps: string[], session_id: string) => requestJson<RoadmapResponse>('/api/roadmap/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role_title, skill_gaps, session_id }) })
export const generateCareerPlan = (role_title: string, skill_gaps: string[], weekly_hours: number, session_id: string) => requestJson<CareerPlanResponse>('/api/planner/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role_title, skill_gaps, weekly_hours, session_id }) })
export const getSessions = async () => (await requestJson<{ sessions: SessionSummary[] }>('/api/sessions')).sessions
export const getSession = (session_id: string) => requestJson<SessionDetail>(`/api/sessions/${session_id}`)
