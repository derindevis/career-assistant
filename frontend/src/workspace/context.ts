import { createContext, useContext } from 'react'
import type {
  CareerPlanResponse,
  InterviewEvaluationResponse,
  InterviewQuestion,
  InterviewSetupResponse,
  JobMatchResponse,
  ModelHealthResponse,
  RagResponse,
  ResumeAnalysisResponse,
  ResumeUploadResponse,
  RoadmapResponse,
  SessionDetail,
  SessionSummary,
} from '../services/api'

export type PracticeResult = { question: string; answer: string; evaluation: InterviewEvaluationResponse }

export type InterviewLevel = 'New to the field' | 'Experienced' | 'Senior' | 'Manager'
export type InterviewProfile = { roles: string[]; level: InterviewLevel; skills: string[] }

export const INTERVIEW_LEVELS: InterviewLevel[] = ['New to the field', 'Experienced', 'Senior', 'Manager']
export const INTERVIEW_LEVEL_DIFFICULTY: Record<InterviewLevel, 'Beginner' | 'Intermediate' | 'Advanced'> = {
  'New to the field': 'Beginner',
  Experienced: 'Intermediate',
  Senior: 'Advanced',
  Manager: 'Advanced',
}

export type WorkspaceValue = {
  modelHealth: ModelHealthResponse | null
  roles: string[]
  selectedResume: File | null
  setSelectedResume: (file: File | null) => void
  resumeResult: ResumeUploadResponse | null
  resumeError: string
  isUploading: boolean
  handleResumeUpload: () => Promise<ResumeUploadResponse | null>
  analysis: ResumeAnalysisResponse | null
  analysisError: string
  isAnalysing: boolean
  handleAnalysis: () => Promise<void>
  role: string
  setRole: (value: string) => void
  customRoleTitle: string
  setCustomRoleTitle: (value: string) => void
  jobDescription: string
  setJobDescription: (value: string) => void
  jobMatch: JobMatchResponse | null
  jobError: string
  isMatching: boolean
  handleJobMatch: () => Promise<void>
  interviewSetup: InterviewSetupResponse | null
  isLoadingInterviewSetup: boolean
  refreshInterviewSetup: () => Promise<InterviewSetupResponse | null>
  interviewProfile: InterviewProfile | null
  saveInterviewProfile: (profile: InterviewProfile) => void
  clearInterviewProfile: () => void
  interviewRole: string
  interviewLevel: InterviewLevel
  interviewSkills: string[]
  questions: InterviewQuestion[]
  questionIndex: number
  answer: string
  setAnswer: (value: string) => void
  evaluation: InterviewEvaluationResponse | null
  interviewError: string
  isGeneratingQuestions: boolean
  isEvaluating: boolean
  practiceResults: PracticeResult[]
  startInterviewPractice: (profile: InterviewProfile) => Promise<void>
  handleEvaluateAnswer: () => Promise<void>
  handleNextQuestion: () => void
  handleSelectQuestion: (index: number) => void
  ragQuestion: string
  setRagQuestion: (value: string) => void
  ragResult: RagResponse | null
  ragError: string
  isQueryingRag: boolean
  handleRagQuery: () => Promise<void>
  roadmapRole: string
  setRoadmapRole: (value: string) => void
  roadmap: RoadmapResponse | null
  roadmapError: string
  isRoadmapping: boolean
  handleRoadmap: () => Promise<void>
  planRole: string
  setPlanRole: (value: string) => void
  weeklyHours: number
  setWeeklyHours: (value: number) => void
  planGaps: string
  setPlanGaps: (value: string) => void
  careerPlan: CareerPlanResponse | null
  planError: string
  isPlanning: boolean
  handleCareerPlan: () => Promise<void>
  history: SessionSummary[]
  selectedHistory: SessionDetail | null
  historyError: string
  isLoadingHistory: boolean
  isOpeningHistory: boolean
  loadHistory: () => Promise<void>
  openHistory: (id: string) => Promise<void>
}

export const WorkspaceContext = createContext<WorkspaceValue | null>(null)

export function useWorkspace(): WorkspaceValue {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return value
}
