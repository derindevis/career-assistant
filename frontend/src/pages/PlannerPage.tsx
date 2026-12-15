import { useState } from 'react'
import { useWorkspace } from '../workspace/context'
import type { CareerPlanResponse } from '../services/api'
import { downloadPlanPdf } from '../utils/planDownload'
import { parseSkillGaps } from '../services/validation'
import NavIcon from '../components/NavIcon'
import PageHero from '../components/PageHero'
import WorkspaceCard from '../components/WorkspaceCard'

type PlannerViewProps = {
  plan: CareerPlanResponse
  isDownloading?: boolean
  downloadError?: string
  onDownload?: () => void
}

export function PlannerView({ plan, isDownloading = false, downloadError = '', onDownload }: PlannerViewProps) {
  const hasFocusGaps = plan.focus_topics.length > 0
  return (
    <section className="roadmap-result ws-card is-result" aria-live="polite" aria-labelledby="planner-result-title">
      <header className="ws-card-head roadmap-toolbar">
        <span className="ws-card-icon" aria-hidden="true"><NavIcon routeId="planner" /></span>
        <div className="ws-card-heading">
          <p className="roadmap-role">{plan.role_title}</p>
          <h2 id="planner-result-title">Your weekly plan</h2>
          <div className="roadmap-meta-row">
            <p className="roadmap-meta">
              {plan.total_weeks} week{plan.total_weeks === 1 ? '' : 's'} · {plan.weekly_hours} hr{plan.weekly_hours === 1 ? '' : 's'}/week
              {hasFocusGaps ? ` · gaps first: ${plan.focus_topics.join(', ')}` : ''}
            </p>
            <span className={`roadmap-badge${hasFocusGaps ? ' is-gap' : ''}`}>
              {hasFocusGaps ? 'Focus gaps scheduled first' : 'Role template order'}
            </span>
          </div>
        </div>
        <div className="ws-card-aside">
          <button type="button" className="secondary-button roadmap-download" onClick={onDownload} disabled={isDownloading}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
            </svg>
            {isDownloading ? 'Preparing PDF…' : 'Download plan'}
          </button>
        </div>
      </header>
      <div className="ws-card-body">
        {downloadError && <p className="form-error" role="alert">{downloadError}</p>}
        <p className="roadmap-note">{plan.explanation}</p>
        <ol className="roadmap-timeline">
          {plan.tasks.map((task) => (
            <li key={`${task.week}-${task.title}`} className={`roadmap-stage${task.focus_gap ? ' is-highlighted' : ''}`}>
              <span className="roadmap-node" aria-hidden="true">{task.week}</span>
              <article className="roadmap-stage-card">
                <header className="roadmap-stage-head">
                  <div>
                    <p className="roadmap-stage-label">Week {task.week}{task.focus ? ` · ${task.focus}` : ''}</p>
                    <h3>{task.title}</h3>
                  </div>
                  <div className="roadmap-badges">
                    {task.focus_gap && <span className="roadmap-badge is-gap">Focus gap</span>}
                    <span className="roadmap-badge">{task.study_hours} hr{task.study_hours === 1 ? '' : 's'}/week</span>
                  </div>
                </header>
                <p className="roadmap-objective">{task.objective}</p>
                <div className="roadmap-detail-grid">
                  <div>
                    <p className="roadmap-section-label">Practice</p>
                    <p>{task.practice}</p>
                  </div>
                  {task.deliverable && (
                    <div>
                      <p className="roadmap-section-label">Deliverable</p>
                      <p>{task.deliverable}</p>
                    </div>
                  )}
                </div>
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export default function PlannerPage() {
  const {
    roles, planRole, setPlanRole, weeklyHours, setWeeklyHours, planGaps, setPlanGaps,
    careerPlan, planError, isPlanning, handleCareerPlan,
  } = useWorkspace()
  const [isDownloading, setIsDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const gapCount = parseSkillGaps(planGaps).length

  async function handleDownload() {
    if (!careerPlan) return
    setIsDownloading(true)
    setDownloadError('')
    try {
      await downloadPlanPdf(careerPlan)
    } catch {
      setDownloadError('The plan PDF could not be created. Please try again.')
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <section className="page workspace-page" aria-labelledby="planner-title">
      <PageHero
        titleId="planner-title"
        eyebrow="Career planner"
        title="Turn gaps into weekly actions"
        description="Get a week-by-week plan for your role. Focus gaps are scheduled first, extra skills you add become their own weeks, and lower weekly hours spread each topic over two weeks."
        panelTitle="Plan snapshot"
        points={[
          { label: 'Target role', value: planRole },
          { label: 'Weekly study time', value: `${weeklyHours} hr${weeklyHours === 1 ? '' : 's'} per week` },
          { label: 'Extra skill gaps', value: gapCount > 0 ? `${gapCount} added to the plan` : 'None added yet' },
          {
            label: 'Weekly plan',
            value: careerPlan ? `${careerPlan.total_weeks} week${careerPlan.total_weeks === 1 ? '' : 's'} · ${careerPlan.tasks.length} action${careerPlan.tasks.length === 1 ? '' : 's'}` : 'Not created yet',
            tone: careerPlan ? 'good' : 'neutral',
          },
        ]}
        panelFooter="1–3 hours per week gives each topic two weeks; 4 or more gives one week per topic."
      />

      <div className="workspace-stack">
        <WorkspaceCard
          titleId="planner-form-title"
          title="Plan details"
          description="Set your target role, weekly study hours, and any gaps you want scheduled first."
          icon={<NavIcon routeId="planner" />}
        >
          <div className="ws-form">
            <div className="form-grid two">
              <div className="field-group">
                <label htmlFor="planner-role">Role</label>
                <select id="planner-role" value={planRole} onChange={(event) => setPlanRole(event.target.value)}>
                  {roles.map((item) => <option key={item}>{item}</option>)}
                </select>
              </div>
              <div className="field-group">
                <label htmlFor="planner-hours">Weekly study hours (1–20)</label>
                <input
                  id="planner-hours"
                  type="number"
                  min="1"
                  max="20"
                  value={weeklyHours}
                  onChange={(event) => setWeeklyHours(Math.min(20, Math.max(1, Number(event.target.value) || 1)))}
                />
              </div>
              <div className="field-group is-wide">
                <label htmlFor="planner-gaps">Skill gaps (comma separated)</label>
                <input
                  id="planner-gaps"
                  type="text"
                  value={planGaps}
                  onChange={(event) => setPlanGaps(event.target.value)}
                  placeholder="e.g. SQL, Testing, Docker"
                />
                <p className="field-help">Any skill you add is included in the plan and becomes its own week.</p>
              </div>
            </div>
            <div className="form-actions">
              <button type="button" className="primary-button" onClick={handleCareerPlan} disabled={isPlanning}>
                {isPlanning ? 'Creating your plan…' : 'Create weekly career plan'}
              </button>
            </div>
            {planError && <p className="form-error" role="alert">{planError}</p>}
          </div>
        </WorkspaceCard>

        {careerPlan && (
          <PlannerView
            plan={careerPlan}
            isDownloading={isDownloading}
            downloadError={downloadError}
            onDownload={handleDownload}
          />
        )}
      </div>
    </section>
  )
}
