import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  analyseResume,
  evaluateInterviewAnswer,
  generateCareerPlan,
  generateInterviewQuestions,
  generateRoadmap,
  getInterviewSetup,
  getModelHealth,
  getRoles,
  getSession,
  getSessions,
  matchJob,
  queryKnowledgeBase,
  uploadResume,
  type CareerPlanResponse,
  type InterviewEvaluationResponse,
  type InterviewQuestion,
  type InterviewSetupResponse,
  type JobMatchResponse,
  type ModelHealthResponse,
  type RagResponse,
  type ResumeAnalysisResponse,
  type ResumeUploadResponse,
  type RoadmapResponse,
  type SessionDetail,
  type SessionSummary,
} from '../services/api'
import { parseSkillGaps } from '../services/validation'
import {
  INTERVIEW_LEVELS,
  INTERVIEW_LEVEL_DIFFICULTY,
  WorkspaceContext,
  type InterviewLevel,
  type InterviewProfile,
  type PracticeResult,
} from './context'

const DEFAULT_ROLE = 'Python Developer (entry level)'
const DEFAULT_ROLES = [
  'AI Engineer (entry level)',
  'Machine Learning Engineer (entry level)',
  DEFAULT_ROLE,
  'Data Analyst / Junior Data Scientist',
  'Junior Software Engineer',
  'Full-Stack Developer (entry level)',
]
const INTERVIEW_QUESTION_COUNT = 5
const INTERVIEW_PROFILE_STORAGE_PREFIX = 'hermes.interview-profile.v1'

function interviewProfileStorageKey(account: string) {
  return `${INTERVIEW_PROFILE_STORAGE_PREFIX}.${account}`
}

function loadStoredInterviewProfile(account: string): InterviewProfile | null {
  if (typeof window === 'undefined' || !window.localStorage) return null
  try {
    const raw = window.localStorage.getItem(interviewProfileStorageKey(account))
    if (!raw) return null
    const parsed = JSON.parse(raw) as { roles?: unknown; level?: unknown; skills?: unknown }
    const roles = Array.isArray(parsed.roles)
      ? parsed.roles.filter((role): role is string => typeof role === 'string' && role.trim().length > 0).slice(0, 3)
      : []
    const skills = Array.isArray(parsed.skills)
      ? parsed.skills.filter((skill): skill is string => typeof skill === 'string' && skill.trim().length > 0).slice(0, 20)
      : []
    const level = INTERVIEW_LEVELS.includes(parsed.level as InterviewLevel)
      ? (parsed.level as InterviewLevel)
      : 'New to the field'
    if (roles.length === 0) return null
    return { roles, level, skills }
  } catch {
    return null
  }
}

function storeInterviewProfile(account: string, profile: InterviewProfile) {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(interviewProfileStorageKey(account), JSON.stringify(profile))
  } catch {
    // Local storage can be unavailable or full; the in-memory profile still works.
  }
}

export default function WorkspaceProvider({ children, account = 'local' }: { children: ReactNode; account?: string }) {
  const [sessionId] = useState(() => crypto.randomUUID())
  const [modelHealth, setModelHealth] = useState<ModelHealthResponse | null>(null)
  const [roles, setRoles] = useState<string[]>(DEFAULT_ROLES)

  const [selectedResume, setSelectedResume] = useState<File | null>(null)
  const [resumeResult, setResumeResult] = useState<ResumeUploadResponse | null>(null)
  const [resumeError, setResumeError] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [analysis, setAnalysis] = useState<ResumeAnalysisResponse | null>(null)
  const [analysisError, setAnalysisError] = useState('')
  const [isAnalysing, setIsAnalysing] = useState(false)

  const [role, setRole] = useState(DEFAULT_ROLE)
  const [customRoleTitle, setCustomRoleTitle] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [jobMatch, setJobMatch] = useState<JobMatchResponse | null>(null)
  const [jobError, setJobError] = useState('')
  const [isMatching, setIsMatching] = useState(false)

  const [interviewSetup, setInterviewSetup] = useState<InterviewSetupResponse | null>(null)
  const [isLoadingInterviewSetup, setIsLoadingInterviewSetup] = useState(true)
  const [interviewProfile, setInterviewProfile] = useState<InterviewProfile | null>(() => loadStoredInterviewProfile(account))
  const [interviewRole, setInterviewRole] = useState(DEFAULT_ROLE)
  const [interviewLevel, setInterviewLevel] = useState<InterviewLevel>('New to the field')
  const [interviewSkills, setInterviewSkills] = useState<string[]>([])
  const [questions, setQuestions] = useState<InterviewQuestion[]>([])
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answersByQuestion, setAnswersByQuestion] = useState<Record<number, string>>({})
  const [evaluationsByQuestion, setEvaluationsByQuestion] = useState<Record<number, InterviewEvaluationResponse>>({})
  const [interviewError, setInterviewError] = useState('')
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false)
  const [isEvaluating, setIsEvaluating] = useState(false)
  const answer = answersByQuestion[questionIndex] ?? ''
  const evaluation = evaluationsByQuestion[questionIndex] ?? null
  const practiceResults: PracticeResult[] = questions.flatMap((question, index) => {
    const result = evaluationsByQuestion[index]
    return result ? [{ question: question.question, answer: answersByQuestion[index] ?? '', evaluation: result }] : []
  })

  const [ragQuestion, setRagQuestion] = useState('')
  const [ragResult, setRagResult] = useState<RagResponse | null>(null)
  const [ragError, setRagError] = useState('')
  const [isQueryingRag, setIsQueryingRag] = useState(false)

  const [roadmapRole, setRoadmapRole] = useState(DEFAULT_ROLE)
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null)
  const [roadmapError, setRoadmapError] = useState('')
  const [isRoadmapping, setIsRoadmapping] = useState(false)

  const [planRole, setPlanRole] = useState(DEFAULT_ROLE)
  const [weeklyHours, setWeeklyHours] = useState(5)
  const [planGaps, setPlanGaps] = useState('')
  const [careerPlan, setCareerPlan] = useState<CareerPlanResponse | null>(null)
  const [planError, setPlanError] = useState('')
  const [isPlanning, setIsPlanning] = useState(false)

  const [history, setHistory] = useState<SessionSummary[]>([])
  const [selectedHistory, setSelectedHistory] = useState<SessionDetail | null>(null)
  const [historyError, setHistoryError] = useState('')
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [isOpeningHistory, setIsOpeningHistory] = useState(false)

  const refreshInterviewSetup = useCallback(async () => {
    setIsLoadingInterviewSetup(true)
    try {
      const result = await getInterviewSetup()
      setInterviewSetup(result)
      return result
    } catch {
      setInterviewSetup(null)
      return null
    } finally {
      setIsLoadingInterviewSetup(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    getModelHealth()
      .then((result) => { if (active) setModelHealth(result) })
      .catch(() => { if (active) setModelHealth({ available: false, model: 'qwen2.5:3b', message: 'The model service is unavailable.' }) })
    getRoles()
      .then((result) => { if (active) setRoles(result) })
      .catch(() => { if (active) setRoles(DEFAULT_ROLES) })
    getInterviewSetup()
      .then((result) => { if (active) setInterviewSetup(result) })
      .catch(() => { if (active) setInterviewSetup(null) })
      .finally(() => { if (active) setIsLoadingInterviewSetup(false) })
    return () => { active = false }
  }, [])

  async function handleResumeUpload(): Promise<ResumeUploadResponse | null> {
    if (!selectedResume) {
      setResumeError('Choose a text-based PDF resume before uploading.')
      return null
    }
    setIsUploading(true)
    setResumeError('')
    setResumeResult(null)
    try {
      const result = await uploadResume(selectedResume)
      setResumeResult(result)
      return result
    } catch (uploadError) {
      setResumeError(uploadError instanceof Error ? uploadError.message : 'The resume could not be uploaded.')
      return null
    } finally {
      setIsUploading(false)
    }
  }

  async function handleAnalysis() {
    setIsAnalysing(true); setAnalysisError(''); setAnalysis(null)
    try { setAnalysis(await analyseResume(sessionId)) } catch (analysisFailure) { setAnalysisError(analysisFailure instanceof Error ? analysisFailure.message : 'Analysis failed.') } finally { setIsAnalysing(false) }
  }

  async function handleJobMatch() {
    setJobError(''); setJobMatch(null); setIsMatching(true)
    try {
      const result = await matchJob(role === 'Custom role' ? customRoleTitle : role, jobDescription, sessionId)
      setJobMatch(result)
      setPlanGaps(result.missing_or_unverified_skills.join(', '))
    } catch (matchFailure) { setJobError(matchFailure instanceof Error ? matchFailure.message : 'Job matching failed.') } finally { setIsMatching(false) }
  }

  function saveInterviewProfile(profile: InterviewProfile) {
    const cleaned: InterviewProfile = {
      roles: profile.roles.map((role) => role.trim()).filter(Boolean).slice(0, 3),
      level: profile.level,
      skills: profile.skills.map((skill) => skill.trim()).filter(Boolean).slice(0, 20),
    }
    if (cleaned.roles.length === 0) return
    storeInterviewProfile(account, cleaned)
    setInterviewProfile(cleaned)
  }

  function clearInterviewProfile() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(interviewProfileStorageKey(account))
      } catch {
        // Ignore storage errors; in-memory state is still cleared below.
      }
    }
    setInterviewProfile(null)
    setQuestions([])
    setQuestionIndex(0)
    setAnswersByQuestion({})
    setEvaluationsByQuestion({})
    setInterviewError('')
    setInterviewRole(DEFAULT_ROLE)
    setInterviewLevel('New to the field')
    setInterviewSkills([])
  }

  async function startInterviewPractice(profile: InterviewProfile) {
    const role = profile.roles[0]?.trim() || DEFAULT_ROLE
    const difficulty = INTERVIEW_LEVEL_DIFFICULTY[profile.level]
    setInterviewRole(role)
    setInterviewLevel(profile.level)
    setInterviewSkills(profile.skills)
    setQuestions([])
    setQuestionIndex(0)
    setAnswersByQuestion({})
    setEvaluationsByQuestion({})
    setInterviewError('')
    setIsGeneratingQuestions(true)
    try {
      const result = await generateInterviewQuestions(role, difficulty, INTERVIEW_QUESTION_COUNT, profile.skills)
      setQuestions(result.questions)
      setQuestionIndex(0)
    } catch (failure) {
      setInterviewError(failure instanceof Error ? failure.message : 'Question generation failed.')
    } finally {
      setIsGeneratingQuestions(false)
    }
  }

  function setAnswer(value: string) {
    const index = questionIndex
    setAnswersByQuestion((existing) => ({ ...existing, [index]: value }))
    setEvaluationsByQuestion((existing) => {
      if (!(index in existing)) return existing
      const next = { ...existing }
      delete next[index]
      return next
    })
  }

  async function handleEvaluateAnswer() {
    const currentQuestion = questions[questionIndex]
    const currentAnswer = answersByQuestion[questionIndex] ?? ''
    if (!currentQuestion || !currentAnswer.trim()) { setInterviewError('Write an answer before requesting feedback.'); return }
    setIsEvaluating(true); setInterviewError('')
    const index = questionIndex
    try {
      const result = await evaluateInterviewAnswer(interviewRole, currentQuestion, currentAnswer, sessionId, interviewLevel)
      setEvaluationsByQuestion((existing) => ({ ...existing, [index]: result }))
    } catch (failure) { setInterviewError(failure instanceof Error ? failure.message : 'Evaluation failed.') } finally { setIsEvaluating(false) }
  }

  function handleNextQuestion() {
    setQuestionIndex((current) => Math.min(current + 1, Math.max(questions.length - 1, 0)))
    setInterviewError('')
  }

  function handleSelectQuestion(index: number) {
    if (index < 0 || index >= questions.length) return
    setQuestionIndex(index)
    setInterviewError('')
  }

  async function handleRagQuery() {
    if (!ragQuestion.trim()) { setRagError('Enter a question before asking the knowledge base.'); return }
    setIsQueryingRag(true); setRagError(''); setRagResult(null)
    try { setRagResult(await queryKnowledgeBase(ragQuestion)) } catch (failure) { setRagError(failure instanceof Error ? failure.message : 'Knowledge-base query failed.') } finally { setIsQueryingRag(false) }
  }

  async function handleRoadmap() {
    setRoadmapError(''); setRoadmap(null); setIsRoadmapping(true)
    try { setRoadmap(await generateRoadmap(roadmapRole, jobMatch?.missing_or_unverified_skills ?? [], sessionId)) } catch (failure) { setRoadmapError(failure instanceof Error ? failure.message : 'Roadmap generation failed.') } finally { setIsRoadmapping(false) }
  }

  async function handleCareerPlan() {
    setPlanError(''); setCareerPlan(null); setIsPlanning(true)
    try { setCareerPlan(await generateCareerPlan(planRole, parseSkillGaps(planGaps), weeklyHours, sessionId)) } catch (failure) { setPlanError(failure instanceof Error ? failure.message : 'Career plan creation failed.') } finally { setIsPlanning(false) }
  }

  const loadHistory = useCallback(async () => {
    setHistoryError(''); setIsLoadingHistory(true)
    try { setHistory(await getSessions()) } catch (failure) { setHistory([]); setHistoryError(failure instanceof Error ? failure.message : 'Session history could not be loaded.') } finally { setIsLoadingHistory(false) }
  }, [])

  const openHistory = useCallback(async (id: string) => {
    setHistoryError(''); setIsOpeningHistory(true)
    try { setSelectedHistory(await getSession(id)) } catch (failure) { setSelectedHistory(null); setHistoryError(failure instanceof Error ? failure.message : 'Session details could not be loaded.') } finally { setIsOpeningHistory(false) }
  }, [])

  return (
    <WorkspaceContext.Provider value={{
      modelHealth, roles,
      selectedResume, setSelectedResume, resumeResult, resumeError, isUploading, handleResumeUpload,
      analysis, analysisError, isAnalysing, handleAnalysis,
      role, setRole, customRoleTitle, setCustomRoleTitle, jobDescription, setJobDescription, jobMatch, jobError, isMatching, handleJobMatch,
      interviewSetup, isLoadingInterviewSetup, refreshInterviewSetup, interviewProfile, saveInterviewProfile, clearInterviewProfile,
      interviewRole, interviewLevel, interviewSkills, questions, questionIndex, answer, setAnswer, evaluation, interviewError, isGeneratingQuestions, isEvaluating, practiceResults, startInterviewPractice, handleEvaluateAnswer, handleNextQuestion, handleSelectQuestion,
      ragQuestion, setRagQuestion, ragResult, ragError, isQueryingRag, handleRagQuery,
      roadmapRole, setRoadmapRole, roadmap, roadmapError, isRoadmapping, handleRoadmap,
      planRole, setPlanRole, weeklyHours, setWeeklyHours, planGaps, setPlanGaps, careerPlan, planError, isPlanning, handleCareerPlan,
      history, selectedHistory, historyError, isLoadingHistory, isOpeningHistory, loadHistory, openHistory,
    }}>
      {children}
    </WorkspaceContext.Provider>
  )
}
