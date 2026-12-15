import { useEffect, useState } from 'react'
import { INTERVIEW_LEVELS, useWorkspace, type InterviewProfile } from '../workspace/context'
import type { InterviewEvaluationResponse, InterviewSetupResponse } from '../services/api'
import NavIcon from '../components/NavIcon'
import PageHero from '../components/PageHero'
import WorkspaceCard from '../components/WorkspaceCard'

const EMPTY_DRAFT: InterviewProfile = { roles: [], level: 'New to the field', skills: [] }
const MAX_ROLES = 3
const MAX_SKILLS = 20
const MAX_ROLE_LENGTH = 100
const MAX_SKILL_LENGTH = 40
const PRACTICE_QUESTION_COUNT = 5

export function InterviewEvaluationFeedback({ evaluation }: { evaluation: InterviewEvaluationResponse }) {
  return (
    <section className="feedback-card" aria-live="polite">
      <p className="feedback-kicker">Practice feedback</p>
      <h3>{evaluation.score}/10 practice score</h3>
      <ul className="rubric-grid">
        <li><span>Technical correctness</span><strong>{evaluation.rubric.technical_correctness}/4</strong></li>
        <li><span>Relevance</span><strong>{evaluation.rubric.relevance}/2</strong></li>
        <li><span>Conceptual understanding</span><strong>{evaluation.rubric.conceptual_understanding}/2</strong></li>
        <li><span>Completeness</span><strong>{evaluation.rubric.completeness}/2</strong></li>
      </ul>
      {evaluation.strengths.length > 0 && (
        <div className="feedback-section">
          <h4>Strengths</h4>
          <ul>{evaluation.strengths.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      )}
      {evaluation.missing_concepts.length > 0 && (
        <div className="feedback-section">
          <h4>Missing concepts</h4>
          <ul>{evaluation.missing_concepts.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      )}
      <div className="feedback-section">
        <h4>Reference-answer outline</h4>
        <ul>{evaluation.reference_answer_outline.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
      {evaluation.improvements.length > 0 && (
        <div className="feedback-section">
          <h4>Improve next</h4>
          <ul>{evaluation.improvements.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      )}
      <p className="disclaimer">{evaluation.disclaimer}</p>
    </section>
  )
}

export default function InterviewPage() {
  const {
    roles, resumeError, selectedResume, setSelectedResume, isUploading, handleResumeUpload,
    interviewSetup, isLoadingInterviewSetup, refreshInterviewSetup,
    interviewProfile, saveInterviewProfile, clearInterviewProfile,
    interviewRole, interviewLevel, interviewSkills, questions, questionIndex, answer, setAnswer, evaluation,
    interviewError, isGeneratingQuestions, isEvaluating, practiceResults,
    startInterviewPractice, handleEvaluateAnswer, handleNextQuestion, handleSelectQuestion,
  } = useWorkspace()

  const [view, setView] = useState<'welcome' | 'ready' | 'practice'>(() => (interviewProfile ? 'ready' : 'welcome'))
  const [step, setStep] = useState<1 | 2>(1)
  const [draft, setDraft] = useState<InterviewProfile>(() => interviewProfile ?? EMPTY_DRAFT)
  const [prefillMessage, setPrefillMessage] = useState('')
  const [wizardError, setWizardError] = useState('')
  const [rolePickerOpen, setRolePickerOpen] = useState(false)
  const [roleInput, setRoleInput] = useState('')
  const [skillPickerOpen, setSkillPickerOpen] = useState(false)
  const [skillInput, setSkillInput] = useState('')

  useEffect(() => {
    document.body.classList.toggle('interview-practice-active', view === 'practice')
    return () => document.body.classList.remove('interview-practice-active')
  }, [view])

  function applyResumeSetup(setup: InterviewSetupResponse) {
    setDraft((current) => ({
      roles: setup.roles.slice(0, MAX_ROLES),
      level: current.level,
      skills: setup.skills.slice(0, 8),
    }))
    setPrefillMessage(
      setup.roles.length > 0 || setup.skills.length > 0
        ? "Filled in from your resume. Change anything that's wrong."
        : 'Resume found, but no familiar skills were detected. Add them below.',
    )
    setWizardError('')
    setRolePickerOpen(false)
    setSkillPickerOpen(false)
    setStep(2)
  }

  function startTypingInstead() {
    setDraft({ roles: [], level: 'New to the field', skills: [] })
    setPrefillMessage('')
    setWizardError('')
    setRolePickerOpen(false)
    setSkillPickerOpen(false)
    setStep(2)
  }

  async function handleReadResume() {
    setWizardError('')
    const result = await handleResumeUpload()
    if (!result) return
    if (result.extraction_status !== 'extracted') {
      setWizardError('That PDF has no selectable text. Try a text-based PDF or type your details instead.')
      return
    }
    const setup = await refreshInterviewSetup()
    if (!setup || !setup.has_resume) {
      setWizardError('Your resume was uploaded, but it could not be read right now. You can type your details instead.')
      return
    }
    applyResumeSetup(setup)
  }

  function addRole() {
    const value = roleInput.trim().slice(0, MAX_ROLE_LENGTH)
    if (!value) { setWizardError('Type or choose a role to add.'); return }
    if (draft.roles.length >= MAX_ROLES) { setWizardError('You can add up to 3 roles.'); return }
    if (draft.roles.some((role) => role.toLowerCase() === value.toLowerCase())) { setWizardError('That role is already in your list.'); return }
    setDraft((current) => ({ ...current, roles: [...current.roles, value] }))
    setRoleInput('')
    setRolePickerOpen(false)
    setWizardError('')
  }

  function removeRole(roleToRemove: string) {
    setDraft((current) => ({ ...current, roles: current.roles.filter((role) => role !== roleToRemove) }))
    setWizardError('')
  }

  function addSkill() {
    const value = skillInput.trim().slice(0, MAX_SKILL_LENGTH)
    if (!value) { setWizardError('Type a skill to add.'); return }
    if (draft.skills.length >= MAX_SKILLS) { setWizardError('You can add up to 20 skills.'); return }
    if (draft.skills.some((skill) => skill.toLowerCase() === value.toLowerCase())) { setWizardError('That skill is already in your list.'); return }
    setDraft((current) => ({ ...current, skills: [...current.skills, value] }))
    setSkillInput('')
    setSkillPickerOpen(false)
    setWizardError('')
  }

  function removeSkill(skillToRemove: string) {
    setDraft((current) => ({ ...current, skills: current.skills.filter((skill) => skill !== skillToRemove) }))
    setWizardError('')
  }

  function handleFinishSetup() {
    const cleaned: InterviewProfile = {
      roles: draft.roles.map((role) => role.trim()).filter(Boolean).slice(0, MAX_ROLES),
      level: draft.level,
      skills: draft.skills.map((skill) => skill.trim()).filter(Boolean).slice(0, MAX_SKILLS),
    }
    if (cleaned.roles.length === 0) { setWizardError('Add at least one role to practise for.'); return }
    saveInterviewProfile(cleaned)
    setDraft(cleaned)
    setWizardError('')
    setView('ready')
  }

  function handleEditProfile() {
    setDraft(interviewProfile ?? EMPTY_DRAFT)
    setPrefillMessage('')
    setWizardError('')
    setRolePickerOpen(false)
    setSkillPickerOpen(false)
    setRoleInput('')
    setSkillInput('')
    setStep(2)
    setView('welcome')
  }

  function handleStartOver() {
    clearInterviewProfile()
    setSelectedResume(null)
    setDraft(EMPTY_DRAFT)
    setPrefillMessage('')
    setWizardError('')
    setRolePickerOpen(false)
    setSkillPickerOpen(false)
    setRoleInput('')
    setSkillInput('')
    setStep(1)
    setView('welcome')
    void refreshInterviewSetup()
  }

  function handleStartPractice(profile: InterviewProfile | null) {
    if (!profile) {
      setStep(2)
      setView('welcome')
      return
    }
    setView('practice')
    void startInterviewPractice(profile)
  }

  function renderWelcome() {
    const showStepTwo = step === 2
    const canFinish = draft.roles.length > 0
    const availableRoleSuggestions = roles.filter(
      (role) => !draft.roles.some((selected) => selected.toLowerCase() === role.toLowerCase()),
    )
    const hasResume = Boolean(interviewSetup?.has_resume)
    const resumeUploadControls = (primary: boolean) => (
      <div className="resume-upload-controls ws-form">
        <div className="field-group">
          <label htmlFor="interview-resume-file">Resume PDF</label>
          <input
            id="interview-resume-file"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => setSelectedResume(event.target.files?.[0] ?? null)}
          />
        </div>
        {selectedResume && (
          <p className="file-chip">
            <span className="file-chip-mark" aria-hidden="true">PDF</span>
            <span>Selected: {selectedResume.name}</span>
          </p>
        )}
        <div className="form-actions">
          <button
            type="button"
            className={primary ? 'primary-button' : 'ghost-button'}
            onClick={handleReadResume}
            disabled={isUploading || !selectedResume}
          >
            {isUploading ? 'Reading your resume…' : primary ? 'Read my resume' : 'Upload and refresh'}
          </button>
        </div>
      </div>
    )
    const errors = (
      <>
        {resumeError && <p className="form-error" role="alert">{resumeError}</p>}
        {wizardError && <p className="form-error" role="alert">{wizardError}</p>}
      </>
    )
    const heroPoints = showStepTwo
      ? [
        { label: 'Step 1 · Resume', value: 'Reviewed', tone: 'good' as const },
        {
          label: 'Step 2 · Profile',
          value: draft.roles.length > 0
            ? `${draft.roles.length} role${draft.roles.length === 1 ? '' : 's'} · ${draft.level}`
            : 'Add at least one role',
          tone: draft.roles.length > 0 ? 'good' as const : 'neutral' as const,
        },
        {
          label: 'Your skills',
          value: draft.skills.length > 0 ? `${draft.skills.length} added` : 'None added yet',
        },
        { label: 'Practice format', value: `${PRACTICE_QUESTION_COUNT} questions · typed answers only` },
      ]
      : [
        {
          label: 'Step 1 · Resume',
          value: isLoadingInterviewSetup ? 'Checking your resume…' : hasResume ? 'Resume ready' : 'Optional',
          tone: hasResume ? 'good' as const : 'neutral' as const,
        },
        { label: 'Step 2 · Profile', value: 'Roles, level, and skills' },
        { label: 'Practice format', value: `${PRACTICE_QUESTION_COUNT} questions · ~${PRACTICE_QUESTION_COUNT * 3} min` },
      ]

    return (
      <section className="page workspace-page interview-wizard" aria-labelledby="interview-title">
        <PageHero
          titleId="interview-title"
          eyebrow="Interview practice"
          title={showStepTwo ? 'What are you looking for?' : 'Got a resume?'}
          description={showStepTwo
            ? 'Choose up to 3 roles, set your experience level, and add the skills you want to practise. We use these to shape your questions.'
            : 'We read your uploaded resume and fill in the next steps for you, so you only check them. It happens locally and takes a moment.'}
          panelTitle={showStepTwo ? 'Profile setup' : 'Setup progress'}
          points={heroPoints}
          panelFooter={showStepTwo
            ? 'Practice uses typed answers only — no microphone or camera needed.'
            : 'Your resume stays local and is only used to suggest roles and skills for practice. You can replace it any time on the Resume page.'}
          actions={!showStepTwo ? (
            <button type="button" className="overview-btn overview-btn-ghost" onClick={startTypingInstead}>
              I&apos;ll type it instead
            </button>
          ) : undefined}
        />

        <div className="workspace-stack">
          {showStepTwo ? (
            <WorkspaceCard
              titleId="interview-profile-title"
              title="Your practice profile"
              description="We use your roles, level, and skills to pick questions and tailor feedback."
              icon={<NavIcon routeId="interview" />}
              aside={<span className="ws-badge">{draft.roles.length}/{MAX_ROLES} roles</span>}
            >
              <div className="ws-form wizard-form">
                {prefillMessage && (
                  <p className="wizard-banner" role="status">
                    <span className="wizard-banner-mark" aria-hidden="true">✓</span>
                    {prefillMessage}
                  </p>
                )}

                <div className="wizard-section">
                  <h3 className="wizard-label">Roles you want</h3>
                  <p className="wizard-help">Up to 3. Practice interviews are picked from these.</p>
                  <div className="chip-row">
                    {draft.roles.map((role) => (
                      <button
                        key={role}
                        type="button"
                        className="chip"
                        onClick={() => removeRole(role)}
                        aria-label={`Remove role ${role}`}
                      >
                        {role}<span aria-hidden="true">×</span>
                      </button>
                    ))}
                    {draft.roles.length < MAX_ROLES && (
                      <button
                        type="button"
                        className="chip-add"
                        onClick={() => setRolePickerOpen((open) => !open)}
                        aria-expanded={rolePickerOpen}
                      >
                        + Add another role
                      </button>
                    )}
                  </div>
                  {rolePickerOpen && (
                    <form className="chip-add-form" onSubmit={(event) => { event.preventDefault(); addRole() }}>
                      <input
                        list="interview-role-options"
                        type="text"
                        value={roleInput}
                        onChange={(event) => setRoleInput(event.target.value)}
                        placeholder="Type or choose a role"
                        maxLength={MAX_ROLE_LENGTH}
                        aria-label="Add a role"
                      />
                      <datalist id="interview-role-options">
                        {availableRoleSuggestions.map((role) => <option key={role} value={role} />)}
                      </datalist>
                      <button type="submit" className="ghost-button">Add role</button>
                    </form>
                  )}
                </div>

                <div className="wizard-section">
                  <h3 className="wizard-label">Your level</h3>
                  <div className="level-segmented" role="group" aria-label="Your level">
                    {INTERVIEW_LEVELS.map((level) => (
                      <button
                        key={level}
                        type="button"
                        className="level-option"
                        aria-pressed={draft.level === level}
                        onClick={() => setDraft((current) => ({ ...current, level }))}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="wizard-section">
                  <h3 className="wizard-label">Your skills</h3>
                  <p className="wizard-help">Tap a skill to remove it. Practice questions can be built around these.</p>
                  <div className="chip-row">
                    {draft.skills.map((skill) => (
                      <button
                        key={skill}
                        type="button"
                        className="chip"
                        onClick={() => removeSkill(skill)}
                        aria-label={`Remove skill ${skill}`}
                      >
                        {skill}<span aria-hidden="true">×</span>
                      </button>
                    ))}
                    {skillPickerOpen ? (
                      <form className="chip-add-form" onSubmit={(event) => { event.preventDefault(); addSkill() }}>
                        <input
                          type="text"
                          value={skillInput}
                          onChange={(event) => setSkillInput(event.target.value)}
                          placeholder="e.g. Python"
                          maxLength={MAX_SKILL_LENGTH}
                          aria-label="Add a skill"
                        />
                        <button type="submit" className="ghost-button">Add skill</button>
                      </form>
                    ) : (
                      <button type="button" className="chip-add" onClick={() => setSkillPickerOpen(true)}>
                        + Add a skill
                      </button>
                    )}
                  </div>
                </div>

                {wizardError && <p className="form-error" role="alert">{wizardError}</p>}
                <div className="wizard-actions">
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => { setWizardError(''); setStep(1) }}
                  >
                    Back
                  </button>
                  <button type="button" className="primary-button" onClick={handleFinishSetup} disabled={!canFinish}>
                    Finish
                  </button>
                </div>
              </div>
            </WorkspaceCard>
          ) : isLoadingInterviewSetup ? (
            <WorkspaceCard
              titleId="interview-resume-status-title"
              title="Resume status"
              description="Checking your active local resume."
              icon={<NavIcon routeId="resume" />}
            >
              <div className="loading-panel" aria-live="polite">
                <span className="loading-spinner" aria-hidden="true" />
                <p>Reading your resume...</p>
              </div>
              {errors}
            </WorkspaceCard>
          ) : hasResume ? (
            <>
              <WorkspaceCard
                titleId="interview-resume-ready-title"
                title="Resume ready"
                description={`We found ${interviewSetup?.skills.length ?? 0} skill${interviewSetup?.skills.length === 1 ? '' : 's'} and matched ${interviewSetup?.roles.length ?? 0} role${interviewSetup?.roles.length === 1 ? '' : 's'}. Review them on the next step.`}
                icon={<NavIcon routeId="resume" />}
                aside={<span className="ws-badge is-ai">Active resume</span>}
              >
                <div className="ws-form">
                  <div className="form-actions">
                    <button type="button" className="primary-button" onClick={() => interviewSetup && applyResumeSetup(interviewSetup)}>
                      Continue with my resume
                    </button>
                  </div>
                </div>
              </WorkspaceCard>

              <WorkspaceCard
                titleId="interview-resume-replace-title"
                title="Want to use a different resume?"
                description="Upload a new PDF to replace your saved resume and refresh the suggested roles and skills."
                icon={(
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
                  </svg>
                )}
              >
                {resumeUploadControls(false)}
                {errors}
              </WorkspaceCard>
            </>
          ) : (
            <WorkspaceCard
              titleId="interview-resume-empty-title"
              title="No resume found yet"
              description="Upload a text-based PDF resume and we'll suggest roles and skills. No resume yet? That's fine — you can type them instead."
              icon={<NavIcon routeId="resume" />}
            >
              {resumeUploadControls(true)}
              {errors}
            </WorkspaceCard>
          )}
        </div>
      </section>
    )
  }

  function renderReady() {
    const profile = interviewProfile
    if (!profile) return renderWelcome()
    const primaryRole = profile.roles[0]
    const evaluatedCount = practiceResults.length
    const averageScore = evaluatedCount > 0
      ? (practiceResults.reduce((sum, item) => sum + item.evaluation.score, 0) / evaluatedCount).toFixed(1)
      : null
    return (
      <section className="page workspace-page interview-ready" aria-labelledby="interview-ready-title">
        <PageHero
          titleId="interview-ready-title"
          eyebrow="Interview practice"
          title="You're all set. Here's where to start."
          description="Your profile is saved. We'll use it to pick practice interviews for you."
          panelTitle="Practice profile"
          points={[
            { label: 'Practice role', value: primaryRole },
            { label: 'Level', value: profile.level },
            {
              label: 'Skills',
              value: profile.skills.length > 0 ? `${profile.skills.length} added` : 'None added yet',
              tone: profile.skills.length > 0 ? 'good' : 'neutral',
            },
            {
              label: 'Practice history',
              value: evaluatedCount > 0 && averageScore
                ? `${evaluatedCount} answered · average ${averageScore}/10`
                : 'No answers yet',
              tone: evaluatedCount > 0 ? 'good' : 'neutral',
            },
          ]}
          panelFooter={`${PRACTICE_QUESTION_COUNT} questions · about ${PRACTICE_QUESTION_COUNT * 3} minutes · typed answers only.`}
          actions={(
            <>
              <button type="button" className="overview-btn overview-btn-ghost" onClick={handleEditProfile}>Edit my answers</button>
              <button type="button" className="overview-btn overview-btn-ghost" onClick={handleStartOver}>Start over</button>
            </>
          )}
        />

        <div className="workspace-stack">
          <div className="ready-grid">
            <WorkspaceCard
              className="ready-hero"
              titleId="ready-first-practice-title"
              title={`${primaryRole} interview`}
              description="Built from your role and skills. Answer question by question and get local feedback after each one — typed answers only, no microphone or camera needed."
              icon={<NavIcon routeId="interview" />}
            >
              <span className="ws-badge is-ai">Your first practice</span>
              <div className="ready-meta">
                <span>{profile.level}</span>
                <span>{PRACTICE_QUESTION_COUNT} questions</span>
                <span>~{PRACTICE_QUESTION_COUNT * 3} min</span>
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="primary-button ready-start-button"
                  onClick={() => handleStartPractice(profile)}
                  disabled={isGeneratingQuestions}
                >
                  {isGeneratingQuestions ? 'Preparing your practice…' : 'Start practicing'}
                </button>
              </div>
            </WorkspaceCard>

            <WorkspaceCard
              className="ready-secondary-card"
              titleId="ready-profile-title"
              title="Your practice profile"
              description={`${profile.roles.join(' · ')} · ${profile.level}`}
              icon={(
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                  <path d="M12 3l2.4 5.2 5.6.7-4.1 3.9 1 5.7L12 15.8 7.1 18.5l1-5.7L4 8.9l5.6-.7z" />
                </svg>
              )}
            >
              {profile.skills.length > 0 ? (
                <div className="chip-row">
                  {profile.skills.map((skill) => <span key={skill} className="chip chip-static">{skill}</span>)}
                </div>
              ) : (
                <p className="ready-muted">No skills added yet. Edit your answers to add a few.</p>
              )}
              {evaluatedCount > 0 && averageScore && (
                <p className="ready-last-practice">Last practice: {evaluatedCount} answered · average {averageScore}/10</p>
              )}
              <div className="form-actions ready-profile-actions">
                <button type="button" className="ghost-button" onClick={handleEditProfile}>Edit my answers</button>
              </div>
            </WorkspaceCard>
          </div>
        </div>
      </section>
    )
  }

  function renderPractice() {
    const total = questions.length
    const currentQuestion = questions[questionIndex]
    const answeredCount = practiceResults.length
    const progressPercent = total > 0 ? Math.round(((questionIndex + 1) / total) * 100) : 0
    const resultByQuestion = new Map(practiceResults.map((item) => [item.question, item]))
    const averageScore = answeredCount > 0
      ? (practiceResults.reduce((sum, item) => sum + item.evaluation.score, 0) / answeredCount).toFixed(1)
      : null
    const isComplete = total > 0 && answeredCount === total
    return (
      <section className="page workspace-page interview-practice" aria-labelledby="interview-practice-title">
        <header className="practice-top">
          <button type="button" className="icon-button" aria-label="Exit practice session" onClick={() => setView('ready')}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <div className="practice-title">
            <p className="practice-eyebrow">Practice interview · {interviewLevel}</p>
            <h1 id="interview-practice-title">{interviewRole}</h1>
          </div>
          {total > 0 && (
            <div className="practice-top-progress">
              <span>Question {questionIndex + 1} of {total}</span>
              <div className="practice-progress-track" aria-hidden="true">
                <span style={{ width: `${progressPercent}%` }} />
              </div>
            </div>
          )}
        </header>

        {isGeneratingQuestions ? (
          <div className="practice-state-card" aria-live="polite">
            <span className="loading-spinner" aria-hidden="true" />
            <h2>Preparing your practice interview…</h2>
            <p>Local Qwen is writing {PRACTICE_QUESTION_COUNT} questions for {interviewRole}. This can take a few seconds.</p>
          </div>
        ) : interviewError && total === 0 ? (
          <div className="practice-state-card" role="alert">
            <h2>Could not start this practice</h2>
            <p>{interviewError}</p>
            <div className="practice-state-actions">
              <button type="button" className="primary-button" onClick={() => handleStartPractice(interviewProfile)}>Try again</button>
              <button type="button" className="ghost-button" onClick={() => setView('ready')}>Back to start</button>
            </div>
          </div>
        ) : !currentQuestion ? (
          <div className="practice-state-card">
            <h2>No practice questions yet</h2>
            <p>Return to the start screen and try again.</p>
            <button type="button" className="primary-button" onClick={() => setView('ready')}>Back to start</button>
          </div>
        ) : (
          <div className="practice-grid">
            <div className="practice-column">
              <article className="practice-card question-card">
                <div className="question-meta">
                  <span className="question-number" aria-hidden="true">{questionIndex + 1}</span>
                  <div>
                    <p className="question-role">{interviewRole}</p>
                    {currentQuestion.topic && <p className="question-topic">{currentQuestion.topic}</p>}
                  </div>
                </div>
                <h2>Interview Question</h2>
                <p className="question-text">{currentQuestion.question}</p>
              </article>

              <article className="practice-card answer-card">
                <label htmlFor="interview-answer">Your typed answer</label>
                <p className="answer-hint">No microphone or camera needed — type your answer as you would explain it in an interview.</p>
                <textarea
                  id="interview-answer"
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  placeholder="Write your answer here…"
                  rows={7}
                />
                <div className="answer-actions">
                  <button
                    type="button"
                    className="primary-button"
                    onClick={handleEvaluateAnswer}
                    disabled={isEvaluating || !answer.trim()}
                  >
                    {isEvaluating ? 'Evaluating locally…' : evaluation ? 'Re-evaluate answer' : 'Evaluate answer'}
                  </button>
                  {questionIndex < total - 1 && (
                    <button type="button" className="secondary-button" onClick={handleNextQuestion}>Next question</button>
                  )}
                  {questionIndex === total - 1 && evaluation && (
                    <button type="button" className="secondary-button" onClick={() => setView('ready')}>Finish practice</button>
                  )}
                </div>
                {interviewError && <p className="form-error" role="alert">{interviewError}</p>}
                {evaluation && <InterviewEvaluationFeedback evaluation={evaluation} />}
              </article>
            </div>

            <aside className="practice-column practice-tips-column">
              <article className="practice-card tips-card">
                <div className="tips-heading">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    <path d="M9 18h6M10 21h4M8.5 14.5a6 6 0 1 1 7 0c-.8.7-1.5 1.4-1.5 2.5h-4c0-1.1-.7-1.8-1.5-2.5z" />
                  </svg>
                  <h2>Interview Tips &amp; Advice</h2>
                </div>
                <p className="tips-topic">Topic: {currentQuestion.topic}</p>
                <h3>Key points to cover</h3>
                <ul>{currentQuestion.expected_points.map((point) => <li key={point}>{point}</li>)}</ul>
                <h3>Structure your answer</h3>
                <ol>
                  <li>Start with your approach and any assumptions.</li>
                  <li>Walk through a short example or code sketch.</li>
                  <li>Close with edge cases and trade-offs.</li>
                </ol>
                {interviewSkills.length > 0 && (
                  <>
                    <h3>Use your skills</h3>
                    <p className="tips-skill-copy">
                      Link your answer to {interviewSkills.slice(0, 3).join(', ')} with a concrete example from your work.
                    </p>
                  </>
                )}
                <p className="tips-note">Practice guidance only, not an official hiring score.</p>
              </article>
            </aside>

            <aside className="practice-column practice-progress-column">
              <article className="practice-card progress-card">
                <h2>Progress</h2>
                <div className="progress-summary-row">
                  <p className="progress-count"><strong>{answeredCount}/{total}</strong></p>
                  <p className="progress-time">~{Math.max(1, total * 3)}m</p>
                </div>
                <ol className="progress-list">
                  {questions.map((question, index) => {
                    const result = resultByQuestion.get(question.question)
                    const isCurrent = index === questionIndex
                    return (
                      <li key={`${index}-${question.question}`}>
                        <button
                          type="button"
                          className={`progress-item${isCurrent ? ' is-current' : ''}${result ? ' is-done' : ''}`}
                          aria-current={isCurrent ? 'step' : undefined}
                          onClick={() => handleSelectQuestion(index)}
                        >
                          <span className="progress-marker" aria-hidden="true">{result ? '✓' : index + 1}</span>
                          <span className="progress-text">
                            <span className="progress-title">{question.question}</span>
                            {result && <span className="progress-score">{result.evaluation.score}/10</span>}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ol>
                {isComplete && averageScore && (
                  <p className="progress-summary">Practice complete · Average {averageScore}/10</p>
                )}
              </article>
            </aside>
          </div>
        )}
      </section>
    )
  }

  if (view === 'practice') return renderPractice()
  if (view === 'ready') return renderReady()
  return renderWelcome()
}
