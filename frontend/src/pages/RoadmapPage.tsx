import { useState } from 'react'
import { useWorkspace } from '../workspace/context'
import type { RoadmapResponse } from '../services/api'
import { downloadRoadmapPdf } from '../utils/roadmapDownload'
import NavIcon from '../components/NavIcon'
import PageHero from '../components/PageHero'
import WorkspaceCard from '../components/WorkspaceCard'

type RoadmapViewProps = {
  roadmap: RoadmapResponse
  isDownloading?: boolean
  downloadError?: string
  onDownload?: () => void
}

export function RoadmapView({ roadmap, isDownloading = false, downloadError = '', onDownload }: RoadmapViewProps) {
  const focusGaps = roadmap.stages.filter((stage) => stage.highlighted).length
  return (
    <section className="roadmap-result ws-card is-result" aria-live="polite" aria-labelledby="roadmap-result-title">
      <header className="ws-card-head roadmap-toolbar">
        <span className="ws-card-icon" aria-hidden="true"><NavIcon routeId="roadmap" /></span>
        <div className="ws-card-heading">
          <p className="roadmap-role">{roadmap.role_title}</p>
          <h2 id="roadmap-result-title">Your roadmap</h2>
          <div className="roadmap-meta-row">
            <p className="roadmap-meta">
              {roadmap.stages.length} stages
              {focusGaps > 0 ? ` · ${focusGaps} focus gap${focusGaps === 1 ? '' : 's'}` : ' · no focus gaps from your last job match'}
            </p>
            <span className={`roadmap-badge${roadmap.personalized ? ' is-ai' : ''}`}>
              {roadmap.personalized ? 'Personalized with local AI' : 'Template roadmap'}
            </span>
          </div>
        </div>
        <div className="ws-card-aside">
          <button type="button" className="secondary-button roadmap-download" onClick={onDownload} disabled={isDownloading}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
            </svg>
            {isDownloading ? 'Preparing PDF…' : 'Download roadmap'}
          </button>
        </div>
      </header>
      <div className="ws-card-body">
        {downloadError && <p className="form-error" role="alert">{downloadError}</p>}
        <p className="roadmap-note">{roadmap.note}</p>
        <ol className="roadmap-timeline">
          {roadmap.stages.map((stage, index) => (
            <li key={stage.topic} className={`roadmap-stage${stage.highlighted ? ' is-highlighted' : ''}`}>
              <span className="roadmap-node" aria-hidden="true">{index + 1}</span>
              <article className="roadmap-stage-card">
                <header className="roadmap-stage-head">
                  <div>
                    <p className="roadmap-stage-label">Stage {index + 1}</p>
                    <h3>{stage.topic}</h3>
                  </div>
                  <div className="roadmap-badges">
                    {stage.highlighted && <span className="roadmap-badge is-gap">Focus gap</span>}
                    {stage.estimated_time && <span className="roadmap-badge">{stage.estimated_time}</span>}
                  </div>
                </header>
                <p className="roadmap-objective">{stage.objective}</p>
                {stage.key_concepts.length > 0 && (
                  <div className="roadmap-block">
                    <p className="roadmap-section-label">What to learn</p>
                    <ul className="roadmap-concepts">
                      {stage.key_concepts.map((concept) => <li key={concept}>{concept}</li>)}
                    </ul>
                  </div>
                )}
                <div className="roadmap-detail-grid">
                  <div>
                    <p className="roadmap-section-label">Practice</p>
                    <p>{stage.suggested_practice}</p>
                  </div>
                  {stage.deliverable && (
                    <div>
                      <p className="roadmap-section-label">Portfolio proof</p>
                      <p>{stage.deliverable}</p>
                    </div>
                  )}
                </div>
                {stage.sources.length > 0 && (
                  <p className="roadmap-sources">
                    <strong>Based on local notes:</strong> {stage.sources.join(' · ')}
                  </p>
                )}
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export default function RoadmapPage() {
  const { roles, roadmapRole, setRoadmapRole, roadmap, roadmapError, isRoadmapping, handleRoadmap, jobMatch } = useWorkspace()
  const [isDownloading, setIsDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const gapCount = jobMatch?.missing_or_unverified_skills.length ?? 0

  async function handleDownload() {
    if (!roadmap) return
    setIsDownloading(true)
    setDownloadError('')
    try {
      await downloadRoadmapPdf(roadmap)
    } catch {
      setDownloadError('The roadmap PDF could not be created. Please try again.')
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <section className="page workspace-page" aria-labelledby="roadmap-title">
      <PageHero
        titleId="roadmap-title"
        eyebrow="Career roadmap"
        title="Your step-by-step roadmap"
        description="Each stage explains what to learn, how to practise, and what to build. Topics missing from your latest job match are highlighted."
        panelTitle="Roadmap snapshot"
        points={[
          { label: 'Target role', value: roadmapRole },
          {
            label: 'Focus gaps',
            value: gapCount > 0 ? `${gapCount} from last job match` : 'Run a job match to add gaps',
          },
          {
            label: 'Output',
            value: roadmap
              ? roadmap.personalized ? 'Personalized with local AI' : 'Template roadmap ready'
              : 'Stages, practice, and proof',
            tone: roadmap ? 'good' : 'neutral',
          },
        ]}
        panelFooter="Local Qwen combines role templates with your resume skills and local notes."
      />

      <div className="workspace-stack">
        <WorkspaceCard
          titleId="roadmap-form-title"
          title="Build your roadmap"
          description="Pick the role you are preparing for. Gaps from your latest job match become focus stages."
          icon={<NavIcon routeId="roadmap" />}
        >
          <div className="ws-form">
            <div className="field-group">
              <label htmlFor="roadmap-role">Role</label>
              <select id="roadmap-role" value={roadmapRole} onChange={(event) => setRoadmapRole(event.target.value)}>
                {roles.map((item) => <option key={item}>{item}</option>)}
              </select>
            </div>
            <div className="form-actions">
              <button type="button" className="primary-button" onClick={handleRoadmap} disabled={isRoadmapping}>
                {isRoadmapping ? 'Generating roadmap…' : 'Generate roadmap'}
              </button>
            </div>
            {isRoadmapping && (
              <p className="status-banner" role="status">
                <span className="spinner" aria-hidden="true" />
                Local Qwen is personalizing your roadmap from your resume skills and local notes. This can take a few seconds.
              </p>
            )}
            {roadmapError && <p className="form-error" role="alert">{roadmapError}</p>}
          </div>
        </WorkspaceCard>

        {roadmap && (
          <RoadmapView
            roadmap={roadmap}
            isDownloading={isDownloading}
            downloadError={downloadError}
            onDownload={handleDownload}
          />
        )}
      </div>
    </section>
  )
}
