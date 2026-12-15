import { useEffect, useState } from 'react'
import {
  getBackendHealth,
  getModelHealth,
  getRoles,
  analyseResume,
  matchJob,
  generateInterviewQuestions,
  evaluateInterviewAnswer,
  queryKnowledgeBase,
  generateRoadmap,
  getSession,
  getSessions,
  uploadResume,
  getCurrentUser,
  clearAuthToken,
  hasStoredToken,
  login,
  register,
  generateCareerPlan,
  type HealthResponse,
  type ResumeUploadResponse,
  type ModelHealthResponse,
  type ResumeAnalysisResponse,
  type JobMatchResponse,
  type InterviewQuestion,
  type InterviewEvaluationResponse,
  type RagResponse,
  type RoadmapResponse,
  type SessionDetail,
  type SessionSummary,
  type CareerPlanResponse,
} from './services/api'

type ConnectionState = 'loading' | 'connected' | 'error'
type PracticeResult = { question: string; answer: string; evaluation: InterviewEvaluationResponse }

const features = [
  ['Resume Analysis', 'Upload a text-based PDF and review evidence-based skills.'],
  ['Job Match', 'Compare your resume against an entry-level role.'],
  ['Interview Practice', 'Practise typed answers and receive rubric-based feedback.'],
  ['Career Roadmap', 'Follow practical next steps based on skill gaps.'],
]

export default function App() {
  const [connectionState, setConnectionState] = useState<ConnectionState>('loading')
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [error, setError] = useState('')
  const [selectedResume, setSelectedResume] = useState<File | null>(null)
  const [resumeResult, setResumeResult] = useState<ResumeUploadResponse | null>(null)
  const [resumeError, setResumeError] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [modelHealth, setModelHealth] = useState<ModelHealthResponse | null>(null)
  const [analysis, setAnalysis] = useState<ResumeAnalysisResponse | null>(null)
  const [analysisError, setAnalysisError] = useState('')
  const [isAnalysing, setIsAnalysing] = useState(false)
  const [roles, setRoles] = useState<string[]>([])
  const [role, setRole] = useState('Python Developer (entry level)')
  const [customRoleTitle, setCustomRoleTitle] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [jobMatch, setJobMatch] = useState<JobMatchResponse | null>(null)
  const [jobError, setJobError] = useState('')
  const [interviewRole, setInterviewRole] = useState('Python Developer (entry level)')
  const [difficulty, setDifficulty] = useState('Beginner')
  const [questionCount, setQuestionCount] = useState(5)
  const [questions, setQuestions] = useState<InterviewQuestion[]>([])
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [evaluation, setEvaluation] = useState<InterviewEvaluationResponse | null>(null)
  const [interviewError, setInterviewError] = useState('')
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false)
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [practiceResults, setPracticeResults] = useState<PracticeResult[]>([])
  const [ragQuestion, setRagQuestion] = useState('How should I explain a software project in an interview?')
  const [ragResult, setRagResult] = useState<RagResponse | null>(null)
  const [ragError, setRagError] = useState('')
  const [isQueryingRag, setIsQueryingRag] = useState(false)
  const [sessionId] = useState(() => crypto.randomUUID())
  const [roadmapRole, setRoadmapRole] = useState('Python Developer (entry level)')
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null)
  const [roadmapError, setRoadmapError] = useState('')
  const [history, setHistory] = useState<SessionSummary[]>([])
  const [selectedHistory, setSelectedHistory] = useState<SessionDetail | null>(null)
  const [account, setAccount] = useState<string | null>(null)
  const [authChecking, setAuthChecking] = useState(() => hasStoredToken())
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register')
  const [authUsername, setAuthUsername] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [isAuthenticating, setIsAuthenticating] = useState(false)
  const [careerPlan, setCareerPlan] = useState<CareerPlanResponse | null>(null)
  const [planError, setPlanError] = useState('')
  const [isPlanning, setIsPlanning] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    getBackendHealth(controller.signal)
      .then((result) => {
        setHealth(result)
        setConnectionState('connected')
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError('The local backend is unavailable. Start the FastAPI service and refresh.')
          setConnectionState('error')
        }
      })

    return () => controller.abort()
  }, [])

  useEffect(() => { getModelHealth().then(setModelHealth).catch(() => setModelHealth({ available: false, model: 'qwen2.5:3b', message: 'Ollama is not running locally.' })) }, [])
  useEffect(() => { getRoles().then(setRoles).catch(() => setRoles([])) }, [])
  useEffect(() => {
    if (!hasStoredToken()) return
    getCurrentUser().then((result) => setAccount(result.username)).catch(() => clearAuthToken()).finally(() => setAuthChecking(false))
  }, [])
  useEffect(() => {
    if (!account) return
    getModelHealth().then(setModelHealth).catch(() => setModelHealth({ available: false, model: 'qwen2.5:3b', message: 'The model service is unavailable.' }))
    getRoles().then(setRoles).catch(() => setRoles([]))
  }, [account])

  async function handleAuthentication() {
    setIsAuthenticating(true); setAuthError('')
    try {
      const result = authMode === 'register' ? await register(authUsername, authPassword) : await login(authUsername, authPassword)
      setAccount(result.username); setAuthPassword('')
    } catch (failure) { setAuthError(failure instanceof Error ? failure.message : 'Could not sign in.') } finally { setIsAuthenticating(false) }
  }

  async function handleResumeUpload() {
    if (!selectedResume) {
      setResumeError('Choose a text-based PDF resume before uploading.')
      return
    }

    setIsUploading(true)
    setResumeError('')
    setResumeResult(null)
    try {
      setResumeResult(await uploadResume(selectedResume))
    } catch (uploadError) {
      setResumeError(uploadError instanceof Error ? uploadError.message : 'The resume could not be uploaded.')
    } finally {
      setIsUploading(false)
    }
  }

  async function handleAnalysis() {
    setIsAnalysing(true); setAnalysisError(''); setAnalysis(null)
    try { setAnalysis(await analyseResume(sessionId)) } catch (analysisFailure) { setAnalysisError(analysisFailure instanceof Error ? analysisFailure.message : 'Analysis failed.') } finally { setIsAnalysing(false) }
  }

  async function handleJobMatch() {
    setJobError(''); setJobMatch(null)
    try { setJobMatch(await matchJob(role === 'Custom role' ? customRoleTitle : role, jobDescription, sessionId)) } catch (matchFailure) { setJobError(matchFailure instanceof Error ? matchFailure.message : 'Job matching failed.') }
  }

  async function handleGenerateQuestions() {
    setIsGeneratingQuestions(true); setInterviewError(''); setQuestions([]); setEvaluation(null); setAnswer(''); setQuestionIndex(0); setPracticeResults([])
    try { setQuestions((await generateInterviewQuestions(interviewRole, difficulty, questionCount)).questions) } catch (failure) { setInterviewError(failure instanceof Error ? failure.message : 'Question generation failed.') } finally { setIsGeneratingQuestions(false) }
  }

  async function handleEvaluateAnswer() {
    const currentQuestion = questions[questionIndex]
    if (!currentQuestion || !answer.trim()) { setInterviewError('Write an answer before requesting feedback.'); return }
    setIsEvaluating(true); setInterviewError(''); setEvaluation(null)
    try { const result = await evaluateInterviewAnswer(interviewRole, currentQuestion, answer, sessionId); setEvaluation(result); setPracticeResults((existing) => [...existing.filter((item) => item.question !== currentQuestion.question), { question: currentQuestion.question, answer, evaluation: result }]) } catch (failure) { setInterviewError(failure instanceof Error ? failure.message : 'Evaluation failed.') } finally { setIsEvaluating(false) }
  }

  function handleNextQuestion() { setQuestionIndex((current) => Math.min(current + 1, questions.length - 1)); setAnswer(''); setEvaluation(null); setInterviewError('') }

  async function handleRagQuery() {
    setIsQueryingRag(true); setRagError(''); setRagResult(null)
    try { setRagResult(await queryKnowledgeBase(ragQuestion)) } catch (failure) { setRagError(failure instanceof Error ? failure.message : 'Knowledge-base query failed.') } finally { setIsQueryingRag(false) }
  }

  async function handleRoadmap() {
    setRoadmapError(''); setRoadmap(null)
    try { setRoadmap(await generateRoadmap(roadmapRole, jobMatch?.missing_or_unverified_skills ?? [], sessionId)) } catch (failure) { setRoadmapError(failure instanceof Error ? failure.message : 'Roadmap generation failed.') }
  }
  async function handleCareerPlan() {
    setPlanError(''); setCareerPlan(null); setIsPlanning(true)
    try { setCareerPlan(await generateCareerPlan(roadmapRole, jobMatch?.missing_or_unverified_skills ?? [], 5, sessionId)) } catch (failure) { setPlanError(failure instanceof Error ? failure.message : 'Career plan creation failed.') } finally { setIsPlanning(false) }
  }
  async function loadHistory() { try { setHistory(await getSessions()) } catch { setHistory([]) } }
  async function openHistory(id: string) { try { setSelectedHistory(await getSession(id)) } catch { setSelectedHistory(null) } }

  if (authChecking) return <main className="app-shell"><section className="hero"><p>Checking your secure session…</p></section></main>
  if (!account) return (
    <main className="app-shell"><section className="hero" aria-labelledby="auth-title"><p className="eyebrow">Hermes AI Career Assistant</p><h1 id="auth-title">Your private career workspace</h1><p className="hero-copy">Create an account to keep resumes, plans, and practice history separate.</p><div className="upload-card"><label htmlFor="auth-username">Username</label><input id="auth-username" value={authUsername} onChange={(event) => setAuthUsername(event.target.value)} autoComplete="username" /><label htmlFor="auth-password">Password</label><input id="auth-password" type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} /><button type="button" onClick={handleAuthentication} disabled={isAuthenticating}>{isAuthenticating ? 'Please wait…' : authMode === 'register' ? 'Create secure account' : 'Sign in'}</button>{authError && <p className="form-error" role="alert">{authError}</p>}<button type="button" className="secondary-button" onClick={() => { setAuthMode(authMode === 'register' ? 'login' : 'register'); setAuthError('') }}>{authMode === 'register' ? 'Already have an account? Sign in' : 'Need an account? Register'}</button></div></section></main>
  )

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#overview">Career Assistant</a><span className="account-label">Signed in as {account} · <button type="button" className="link-button" onClick={() => { clearAuthToken(); setAccount(null) }}>Sign out</button></span>
        <nav aria-label="Primary navigation">
          <a href="#overview">Overview</a>
          <a href="#resume">Resume</a>
          <a href="#interview">Interview</a>
          <a href="#knowledge">Knowledge</a>
          <a href="#roadmap">Roadmap</a>
          <a href="#history">History</a>
        </nav>
      </header>

      <section id="overview" className="hero" aria-labelledby="hero-title">
        <p className="eyebrow">Local-first career preparation</p>
        <h1 id="hero-title">Prepare with clarity, one step at a time.</h1>
        <p className="hero-copy">
          Analyse your resume, identify role-relevant skills, and practise interviews using local AI.
        </p>
        <section className={`status-card ${connectionState}`} aria-live="polite" aria-label="Backend status">
          <span className="status-dot" aria-hidden="true" />
          <div>
            <strong>
              {connectionState === 'loading' && 'Checking local backend…'}
              {connectionState === 'connected' && 'Secure backend connected'}
              {connectionState === 'error' && 'Local backend unavailable'}
            </strong>
            <p>
              {connectionState === 'connected' && `${health?.service} is ready.`}
              {connectionState === 'loading' && 'Waiting for the health check response.'}
              {connectionState === 'error' && error}
            </p>
            {modelHealth && <p className={modelHealth.available ? 'model-ready' : 'model-unavailable'}>AI: {modelHealth.message}</p>}
          </div>
        </section>
      </section>

      <section className="features" aria-labelledby="features-title">
        <div className="section-heading">
          <p className="eyebrow">Your workspace</p>
          <h2 id="features-title">Build career confidence</h2>
        </div>
        <div className="feature-grid">
          {features.map(([title, description], index) => (
            <article className="feature-card" key={title}>
              <span className="feature-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="coming-soon">Available in upcoming milestones</span>
            </article>
          ))}
        </div>
      </section>

      <section id="resume" className="resume-panel" aria-labelledby="resume-title">
        <div className="section-heading">
          <p className="eyebrow">Resume analysis</p>
          <h2 id="resume-title">Upload a text-based PDF</h2>
          <p className="section-copy">One PDF up to 5 MB. A new upload replaces the active local resume.</p>
        </div>
        <div className="upload-card">
          <label htmlFor="resume-file">Resume PDF</label>
          <input
            id="resume-file"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => setSelectedResume(event.target.files?.[0] ?? null)}
          />
          {selectedResume && <p className="selected-file">Selected: {selectedResume.name}</p>}
          <button type="button" onClick={handleResumeUpload} disabled={isUploading}>
            {isUploading ? 'Extracting text…' : 'Upload and extract text'}
          </button>
          {resumeError && <p className="form-error" role="alert">{resumeError}</p>}
          {resumeResult && (
            <section className="extraction-result" aria-live="polite">
              <strong>
                {resumeResult.extraction_status === 'extracted' ? 'Text extracted' : 'No selectable text found'}
              </strong>
              <p>{resumeResult.message}</p>
              {resumeResult.extraction_status === 'extracted' && (
                <>
                  <p className="character-count">{resumeResult.character_count} characters extracted</p>
                  <pre>{resumeResult.text_preview}</pre>
                  <button type="button" onClick={handleAnalysis} disabled={isAnalysing}>
                    {isAnalysing ? 'Analysing locally…' : 'Analyse with local Qwen'}
                  </button>
                </>
              )}
            </section>
          )}
          {analysisError && <p className="form-error" role="alert">{analysisError}</p>}
          {analysis && <section className="analysis-result" aria-live="polite"><h3>Evidence-based analysis</h3><p>{analysis.summary}</p><h4>Technical and other skills</h4><ul>{analysis.skills.map((skill) => <li key={`${skill.name}-${skill.evidence}`}><strong>{skill.name}</strong> — {skill.evidence}</li>)}</ul><h4>Improvement areas</h4><ul>{analysis.improvement_areas.map((item) => <li key={item}>{item}</li>)}</ul></section>}
        </div>
      </section>

      <section id="job-match" className="resume-panel" aria-labelledby="job-match-title">
        <div className="section-heading"><p className="eyebrow">Job match</p><h2 id="job-match-title">Compare against a role</h2><p className="section-copy">The score is deterministic skill coverage, not a hiring probability.</p></div>
        <div className="upload-card"><label htmlFor="role">Role</label><select id="role" value={role} onChange={(event) => setRole(event.target.value)}>{roles.map((item) => <option key={item}>{item}</option>)}<option>Custom role</option></select>
          {role === 'Custom role' && <><label htmlFor="custom-role">Custom role title</label><input id="custom-role" value={customRoleTitle} onChange={(event) => setCustomRoleTitle(event.target.value)} /><label htmlFor="job-description">Job description</label><textarea id="job-description" value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} /></>}
          <button type="button" onClick={handleJobMatch}>Calculate skill match</button>{jobError && <p className="form-error" role="alert">{jobError}</p>}
          {jobMatch && <section className="analysis-result" aria-live="polite"><h3>{jobMatch.match_percentage}% estimated match</h3><p>{jobMatch.scoring_explanation}</p><h4>Matched skills</h4><ul>{jobMatch.matched_skills.map((item) => <li key={item.name}><strong>{item.name}</strong> — {item.evidence}</li>)}</ul><h4>Missing or unverified</h4><ul>{jobMatch.missing_or_unverified_skills.map((item) => <li key={item}>{item}</li>)}</ul></section>}
        </div>
      </section>

      <section id="interview" className="resume-panel" aria-labelledby="interview-title">
        <div className="section-heading"><p className="eyebrow">Interview practice</p><h2 id="interview-title">Practise one answer at a time</h2><p className="section-copy">Feedback is AI-generated practice guidance, not an official hiring score.</p></div>
        <div className="upload-card">
          <label htmlFor="interview-role">Role</label><select id="interview-role" value={interviewRole} onChange={(event) => setInterviewRole(event.target.value)}>{roles.map((item) => <option key={item}>{item}</option>)}</select>
          <label htmlFor="difficulty">Difficulty</label><select id="difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>
          <label htmlFor="question-count">Questions (1–10)</label><input id="question-count" type="number" min="1" max="10" value={questionCount} onChange={(event) => setQuestionCount(Math.min(10, Math.max(1, Number(event.target.value) || 1)))} />
          <button type="button" onClick={handleGenerateQuestions} disabled={isGeneratingQuestions}>{isGeneratingQuestions ? 'Generating locally…' : 'Generate practice questions'}</button>
          {interviewError && <p className="form-error" role="alert">{interviewError}</p>}
          {questions.length > 0 && <section className="analysis-result" aria-live="polite"><p className="character-count">Question {questionIndex + 1} of {questions.length} · {questions[questionIndex].topic}</p><h3>{questions[questionIndex].question}</h3><label htmlFor="answer">Your typed answer</label><textarea id="answer" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Write your answer here…" />
            <button type="button" onClick={handleEvaluateAnswer} disabled={isEvaluating}>{isEvaluating ? 'Evaluating locally…' : 'Evaluate answer'}</button>
            {evaluation && <section className="feedback-card"><h3>{evaluation.score}/10 practice score</h3><ul><li>Technical correctness: {evaluation.rubric.technical_correctness}/4</li><li>Relevance: {evaluation.rubric.relevance}/2</li><li>Conceptual understanding: {evaluation.rubric.conceptual_understanding}/2</li><li>Completeness: {evaluation.rubric.completeness}/2</li></ul><h4>Strengths</h4><ul>{evaluation.strengths.map((item) => <li key={item}>{item}</li>)}</ul><h4>Missing concepts</h4><ul>{evaluation.missing_concepts.map((item) => <li key={item}>{item}</li>)}</ul><h4>Reference-answer outline</h4><ul>{evaluation.reference_answer_outline.map((item) => <li key={item}>{item}</li>)}</ul><h4>Improve next</h4><ul>{evaluation.improvements.map((item) => <li key={item}>{item}</li>)}</ul><p className="disclaimer">{evaluation.disclaimer}</p></section>}
            {questionIndex < questions.length - 1 && <button className="secondary-button" type="button" onClick={handleNextQuestion}>Next question</button>}</section>}
          {practiceResults.length > 0 && <section className="analysis-result"><h3>Current practice session</h3><ul>{practiceResults.map((item) => <li key={item.question}><strong>{item.evaluation.score}/10</strong> — {item.question}</li>)}</ul></section>}
        </div>
      </section>

      <section id="knowledge" className="resume-panel" aria-labelledby="knowledge-title">
        <div className="section-heading"><p className="eyebrow">Local knowledge base</p><h2 id="knowledge-title">Ask a career question</h2><p className="section-copy">Relevant local notes are retrieved with MiniLM, then supplied to Qwen. Source titles are shown below.</p></div>
        <div className="upload-card"><label htmlFor="rag-question">Question</label><textarea id="rag-question" value={ragQuestion} onChange={(event) => setRagQuestion(event.target.value)} />
          <button type="button" onClick={handleRagQuery} disabled={isQueryingRag}>{isQueryingRag ? 'Searching local notes…' : 'Ask local knowledge base'}</button>
          {ragError && <p className="form-error" role="alert">{ragError}</p>}
          {ragResult && <section className="analysis-result" aria-live="polite"><h3>Answer</h3><p>{ragResult.answer}</p><h4>Retrieved sources</h4>{ragResult.sources.length ? <ul>{ragResult.sources.map((source) => <li key={source}>{source}</li>)}</ul> : <p>No supporting local source was found.</p>}</section>}
        </div>
      </section>

      <section id="roadmap" className="resume-panel" aria-labelledby="roadmap-title"><div className="section-heading"><p className="eyebrow">Career roadmap</p><h2 id="roadmap-title">Template-led next steps</h2><p className="section-copy">Topics missing from your latest job match are highlighted.</p></div><div className="upload-card"><label htmlFor="roadmap-role">Role</label><select id="roadmap-role" value={roadmapRole} onChange={(event) => setRoadmapRole(event.target.value)}>{roles.map((item) => <option key={item}>{item}</option>)}</select><button type="button" onClick={handleRoadmap}>Generate roadmap</button>{roadmapError && <p className="form-error" role="alert">{roadmapError}</p>}{roadmap && <section className="analysis-result"><p>{roadmap.note}</p><ol>{roadmap.stages.map((stage) => <li className={stage.highlighted ? 'highlighted-stage' : ''} key={stage.topic}><strong>{stage.topic}</strong> — {stage.objective}<br />Practice: {stage.suggested_practice}</li>)}</ol></section>}</div></section>

      <section className="resume-panel" aria-labelledby="planner-title"><div className="section-heading"><p className="eyebrow">Agentic career planner</p><h2 id="planner-title">Turn gaps into weekly actions</h2><p className="section-copy">The planner prioritises your role and skill gaps, then saves a bounded plan. It never applies to jobs or takes external actions.</p></div><div className="upload-card"><button type="button" onClick={handleCareerPlan} disabled={isPlanning}>{isPlanning ? 'Creating your plan…' : 'Create weekly career plan'}</button>{planError && <p className="form-error" role="alert">{planError}</p>}{careerPlan && <section className="analysis-result"><p>{careerPlan.explanation}</p><ol>{careerPlan.tasks.map((task) => <li key={`${task.week}-${task.title}`}><strong>Week {task.week}: {task.title}</strong> — {task.objective}<br />Practice: {task.practice}</li>)}</ol></section>}</div></section>

      <section id="history" className="resume-panel" aria-labelledby="history-title"><div className="section-heading"><p className="eyebrow">History</p><h2 id="history-title">Saved local sessions</h2><p className="section-copy">Results persist in the local SQLite database.</p></div><div className="upload-card"><button type="button" onClick={loadHistory}>Refresh session history</button>{history.length > 0 && <ul className="history-list">{history.map((item) => <li key={item.id}><button className="history-button" type="button" onClick={() => openHistory(item.id)}>{item.selected_role || item.title} · {new Date(item.created_at * 1000).toLocaleString()}</button></li>)}</ul>}{selectedHistory && <section className="analysis-result"><h3>{selectedHistory.selected_role || selectedHistory.title}</h3><p>{selectedHistory.resume_analyses.length} resume analysis, {selectedHistory.job_matches.length} job match, {selectedHistory.interview_results.length} interview result, and {selectedHistory.roadmaps.length} roadmap record(s) saved.</p></section>}</div></section>
    </main>
  )
}
