import type { MouseEvent } from 'react'
import type { HealthResponse } from '../services/api'
import { useWorkspace } from '../workspace/context'
import NavIcon from '../components/NavIcon'
import type { RouteId } from '../router'

const FLOW_LINKS: { id: 'resume' | 'job-match' | 'interview'; path: string; step: string; action: string }[] = [
  { id: 'resume', path: '/resume', step: '01', action: 'Open resume' },
  { id: 'job-match', path: '/job-match', step: '02', action: 'Check a role' },
  { id: 'interview', path: '/interview', step: '03', action: 'Start practising' },
]

const FLOW_COPY: Record<'resume' | 'job-match' | 'interview', { title: string; body: string }> = {
  resume: {
    title: 'Resume',
    body: 'Upload a PDF and see the skills it proves, with evidence from your own work.',
  },
  'job-match': {
    title: 'Job Match',
    body: 'Compare your resume with a role and see which skills are missing or unverified.',
  },
  interview: {
    title: 'Interview',
    body: 'Answer role questions and get clear feedback on each answer, scored out of ten.',
  },
}

const PLAN_LINKS: { id: Exclude<RouteId, 'overview'>; path: string; action: string; body: string }[] = [
  { id: 'roadmap', path: '/roadmap', action: 'Open roadmap', body: 'A step-by-step path for your target role, with practice and proof for each skill.' },
  { id: 'planner', path: '/planner', action: 'Open planner', body: 'A week-by-week study plan that puts your gaps first and fits your study hours.' },
  { id: 'knowledge', path: '/knowledge', action: 'Ask a question', body: 'Career questions answered from local notes, with the source titles shown.' },
]

type OverviewPageProps = {
  account: string
  connectionState: 'loading' | 'connected' | 'error'
  health: HealthResponse | null
  connectionError: string
  onNavigate: (path: string) => void
}

function isModifiedClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
}

export default function OverviewPage({ account, connectionState, health, connectionError, onNavigate }: OverviewPageProps) {
  const { modelHealth, interviewSetup, interviewProfile, isLoadingInterviewSetup } = useWorkspace()
  const hasResume = Boolean(interviewSetup?.has_resume)
  const skillCount = interviewSetup?.skills.length ?? 0
  const serviceReady = connectionState === 'connected'

  function navigate(event: MouseEvent<HTMLAnchorElement>, path: string) {
    if (isModifiedClick(event)) return
    event.preventDefault()
    onNavigate(path)
  }

  return (
    <section className="page overview-page" aria-labelledby="overview-title">
      <section className="overview-hero">
        <div className="overview-hero-copy">
          <p className="overview-eyebrow">Welcome back, {account}</p>
          <h1 id="overview-title">Career preparation workspace</h1>
          <p className="overview-hero-line">
            Build your resume, match it to a role, practise interviews, and plan the weeks ahead. Everything runs locally on this computer.
          </p>
          <div className="overview-hero-actions">
            <a className="overview-btn overview-btn-primary" href="/resume" onClick={(event) => navigate(event, '/resume')}>
              {hasResume ? 'Open resume' : 'Upload resume'}
            </a>
            <a className="overview-btn overview-btn-ghost" href="/interview" onClick={(event) => navigate(event, '/interview')}>
              Start interview practice
            </a>
          </div>
        </div>

        <aside className="overview-status-panel" aria-label="Workspace status" aria-live="polite">
          <p className="overview-status-title">Your workspace</p>
          <ul className="overview-status-list">
            <li>
              <span className={`overview-status-dot${hasResume ? ' is-good' : ''}`} aria-hidden="true" />
              <div>
                <span className="overview-status-label">Resume</span>
                <span className="overview-status-value">
                  {isLoadingInterviewSetup
                    ? 'Checking…'
                    : hasResume
                      ? `Ready · ${skillCount} skill${skillCount === 1 ? '' : 's'}`
                      : 'Not uploaded yet'}
                </span>
              </div>
            </li>
            <li>
              <span className={`overview-status-dot${interviewProfile ? ' is-good' : ''}`} aria-hidden="true" />
              <div>
                <span className="overview-status-label">Interview profile</span>
                <span className="overview-status-value">{interviewProfile ? 'Saved' : 'Not set up yet'}</span>
              </div>
            </li>
            <li>
              <span className={`overview-status-dot${serviceReady ? ' is-good' : connectionState === 'error' ? ' is-bad' : ''}`} aria-hidden="true" />
              <div>
                <span className="overview-status-label">Local service</span>
                <span className="overview-status-value">
                  {connectionState === 'loading' && 'Checking…'}
                  {connectionState === 'connected' && `${health?.service ?? 'Backend'} connected`}
                  {connectionState === 'error' && 'Unavailable'}
                </span>
              </div>
            </li>
          </ul>
          <p className="overview-status-foot">
            {connectionState === 'error'
              ? connectionError
              : modelHealth
                ? `Local AI: ${modelHealth.message}`
                : 'Checking local AI…'}
          </p>
        </aside>
      </section>

      <section className="overview-section overview-flow" aria-labelledby="overview-flow-title">
        <div className="overview-section-head">
          <h2 id="overview-flow-title">Your three-step prep</h2>
          <p>Start with your resume, then check a role and practise the interview.</p>
        </div>
        <div className="overview-flow-grid">
          {FLOW_LINKS.map((link) => (
            <a
              key={link.id}
              className="overview-flow-card"
              href={link.path}
              onClick={(event) => navigate(event, link.path)}
            >
              <div className="overview-flow-top">
                <span className="overview-flow-icon"><NavIcon routeId={link.id} /></span>
                <span className="overview-flow-step">{link.step}</span>
              </div>
              <h3>{FLOW_COPY[link.id].title}</h3>
              <p>{FLOW_COPY[link.id].body}</p>
              <span className="overview-card-action">{link.action} <span aria-hidden="true">→</span></span>
            </a>
          ))}
        </div>
      </section>

      <section className="overview-section overview-plan" aria-labelledby="overview-plan-title">
        <div className="overview-section-head">
          <h2 id="overview-plan-title">Plan what comes next</h2>
          <p>Turn your gaps into a roadmap, a weekly study plan, or a quick answer from local notes.</p>
        </div>
        <div className="overview-plan-grid">
          {PLAN_LINKS.map((link) => (
            <a
              key={link.id}
              className="overview-plan-card"
              href={link.path}
              onClick={(event) => navigate(event, link.path)}
            >
              <div className="overview-plan-head">
                <span className="overview-plan-icon"><NavIcon routeId={link.id} /></span>
                <h3>{link.id === 'knowledge' ? 'Career Q&A' : link.id === 'roadmap' ? 'Roadmap' : 'Planner'}</h3>
              </div>
              <p>{link.body}</p>
              <span className="overview-card-action">{link.action} <span aria-hidden="true">→</span></span>
            </a>
          ))}
        </div>
      </section>

      <section className="overview-quiet-row" aria-label="Workspace links">
        <span>Saved sessions stay in History. Password and session details live in Account.</span>
        <div className="overview-quiet-links">
          <a href="/history" onClick={(event) => navigate(event, '/history')}>Open history <span aria-hidden="true">→</span></a>
          <a href="/account" onClick={(event) => navigate(event, '/account')}>Open account <span aria-hidden="true">→</span></a>
        </div>
      </section>
    </section>
  )
}
