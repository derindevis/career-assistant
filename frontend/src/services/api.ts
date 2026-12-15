const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000'
const TOKEN_KEY = 'hermes_access_token'

export type HealthResponse = { status: string; service: string }
export type AuthResponse = { access_token: string; token_type: string; username: string }
export type ResumeUploadResponse = { filename: string; extraction_status: 'extracted' | 'empty_or_scanned'; text_preview: string; character_count: number; message: string }
export type ModelHealthResponse = { available: boolean; model: string; message: string }
export type EvidenceItem = { name: string; category: string; evidence: string }
export type ResumeAnalysisResponse = { summary: string; skills: EvidenceItem[]; education: EvidenceItem[]; projects: EvidenceItem[]; experience: EvidenceItem[]; certifications: EvidenceItem[]; strengths: EvidenceItem[]; improvement_areas: string[]; missing_information: string[] }
export type JobMatchResponse = { role_title: string; required_skills: string[]; matched_skills: { name: string; evidence: string }[]; missing_or_unverified_skills: string[]; match_percentage: number; scoring_explanation: string; recommendations: string[] }
export type InterviewQuestion = { question: string; topic: string; expected_points: string[] }
export type InterviewQuestionsResponse = { role: string; difficulty: 'Beginner' | 'Intermediate' | 'Advanced'; questions: InterviewQuestion[] }
export type InterviewEvaluationResponse = { score: number; rubric: { technical_correctness: number; relevance: number; conceptual_understanding: number; completeness: number }; strengths: string[]; missing_concepts: string[]; reference_answer_outline: string[]; improvements: string[]; disclaimer: string }
export type RagResponse = { answer: string; sources: string[] }
export type RoadmapResponse = { role_title: string; stages: { topic: string; objective: string; suggested_practice: string; highlighted: boolean; complete: boolean }[]; note: string }
export type CareerPlanResponse = { role_title: string; weekly_hours: number; skill_gaps: string[]; tasks: { week: number; title: string; objective: string; practice: string; status: string }[]; explanation: string }
export type SessionSummary = { id: string; created_at: number; title: string; selected_role: string | null }
export type SessionDetail = SessionSummary & { resume_analyses: unknown[]; job_matches: unknown[]; interview_results: unknown[]; roadmaps: unknown[]; career_plans: unknown[] }

export function hasStoredToken() { return Boolean(localStorage.getItem(TOKEN_KEY)) }
export function clearAuthToken() { localStorage.removeItem(TOKEN_KEY) }
function authHeaders(headers: HeadersInit = {}) { const token = localStorage.getItem(TOKEN_KEY); return token ? { ...headers, Authorization: `Bearer ${token}` } : headers }

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) { const body = await response.json().catch(() => null) as { detail?: string } | null; if (response.status === 401) clearAuthToken(); throw new Error(body?.detail ?? `Request failed with status ${response.status}`) }
  return response.json() as Promise<T>
}

export async function getBackendHealth(signal?: AbortSignal): Promise<HealthResponse> { return readJson<HealthResponse>(await fetch(`${API_BASE_URL}/api/health`, { signal })) }
export async function register(username: string, password: string): Promise<AuthResponse> { const result = await requestJson<AuthResponse>('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) }); localStorage.setItem(TOKEN_KEY, result.access_token); return result }
export async function login(username: string, password: string): Promise<AuthResponse> { const result = await requestJson<AuthResponse>('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) }); localStorage.setItem(TOKEN_KEY, result.access_token); return result }
export const getCurrentUser = () => requestJson<{ username: string }>('/api/auth/me')
export async function uploadResume(file: File): Promise<ResumeUploadResponse> { const formData = new FormData(); formData.append('file', file); return readJson<ResumeUploadResponse>(await fetch(`${API_BASE_URL}/api/resume/upload`, { method: 'POST', headers: authHeaders(), body: formData })) }
async function requestJson<T>(path: string, options: RequestInit = {}): Promise<T> { return readJson<T>(await fetch(`${API_BASE_URL}${path}`, { ...options, headers: authHeaders(options.headers) })) }
export const getModelHealth = () => requestJson<ModelHealthResponse>('/api/health/llm')
export const analyseResume = (session_id: string) => requestJson<ResumeAnalysisResponse>('/api/resume/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id }) })
export const getRoles = async () => (await requestJson<{ roles: string[] }>('/api/jobs/roles')).roles
export const matchJob = (role_title: string, job_description: string | undefined, session_id: string) => requestJson<JobMatchResponse>('/api/jobs/match', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role_title, job_description: job_description || null, session_id }) })
export const generateInterviewQuestions = (role: string, difficulty: string, count: number) => requestJson<InterviewQuestionsResponse>('/api/interview/questions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role, difficulty, count }) })
export const evaluateInterviewAnswer = (role: string, question: InterviewQuestion, answer: string, session_id: string) => requestJson<InterviewEvaluationResponse>('/api/interview/evaluate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role, question: question.question, expected_points: question.expected_points, answer, session_id }) })
export const queryKnowledgeBase = (query: string) => requestJson<RagResponse>('/api/rag/query', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) })
export const generateRoadmap = (role_title: string, skill_gaps: string[], session_id: string) => requestJson<RoadmapResponse>('/api/roadmap/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role_title, skill_gaps, session_id }) })
export const generateCareerPlan = (role_title: string, skill_gaps: string[], weekly_hours: number, session_id: string) => requestJson<CareerPlanResponse>('/api/planner/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role_title, skill_gaps, weekly_hours, session_id }) })
export const getSessions = async () => (await requestJson<{ sessions: SessionSummary[] }>('/api/sessions')).sessions
export const getSession = (session_id: string) => requestJson<SessionDetail>(`/api/sessions/${session_id}`)
