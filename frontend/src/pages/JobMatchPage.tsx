import { useWorkspace } from '../workspace/context'
import NavIcon from '../components/NavIcon'
import PageHero from '../components/PageHero'
import WorkspaceCard from '../components/WorkspaceCard'

export default function JobMatchPage() {
  const {
    roles, role, setRole, customRoleTitle, setCustomRoleTitle, jobDescription, setJobDescription,
    jobMatch, jobError, isMatching, handleJobMatch,
    interviewSetup, isLoadingInterviewSetup,
  } = useWorkspace()

  const targetRole = role === 'Custom role' ? (customRoleTitle.trim() || 'Custom role') : role
  const hasResume = Boolean(interviewSetup?.has_resume)
  const skillCount = interviewSetup?.skills.length ?? 0
  const matchPercent = jobMatch ? Math.min(100, Math.max(0, jobMatch.match_percentage)) : 0

  return (
    <section className="page workspace-page" aria-labelledby="job-match-title">
      <PageHero
        titleId="job-match-title"
        eyebrow="Job match"
        title="Compare against a role"
        description="See how your resume lines up with the role you want. The score is deterministic skill coverage, not a hiring probability."
        panelTitle="Match snapshot"
        points={[
          { label: 'Target role', value: targetRole },
          {
            label: 'Resume evidence',
            value: isLoadingInterviewSetup
              ? 'Checking…'
              : hasResume
                ? `${skillCount} skill${skillCount === 1 ? '' : 's'} detected`
                : 'Not uploaded yet',
            tone: hasResume ? 'good' : 'neutral',
          },
          {
            label: 'Latest score',
            value: jobMatch ? `${jobMatch.match_percentage}% skill coverage` : 'Not calculated yet',
            tone: jobMatch ? 'good' : 'neutral',
          },
        ]}
        panelFooter="A skill without resume evidence is counted as missing or unverified."
      />

      <div className="workspace-stack">
        <WorkspaceCard
          titleId="job-match-role-title"
          title="Role details"
          description="Choose a target role or paste a job description for a custom match."
          icon={<NavIcon routeId="job-match" />}
        >
          <div className="ws-form">
            <div className="form-grid">
              <div className="field-group">
                <label htmlFor="role">Role</label>
                <select id="role" value={role} onChange={(event) => setRole(event.target.value)}>
                  {roles.map((item) => <option key={item}>{item}</option>)}
                  <option>Custom role</option>
                </select>
              </div>
              {role === 'Custom role' && (
                <>
                  <div className="field-group">
                    <label htmlFor="custom-role">Custom role title</label>
                    <input id="custom-role" value={customRoleTitle} onChange={(event) => setCustomRoleTitle(event.target.value)} />
                  </div>
                  <div className="field-group is-wide">
                    <label htmlFor="job-description">Job description</label>
                    <textarea id="job-description" value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} />
                    <p className="field-help">Matching checks a catalog of common technical, creative, and workplace skills — for example Python, SQL, Video Editing, Photoshop, Communication, or Project Management.</p>
                  </div>
                </>
              )}
            </div>
            <div className="form-actions">
              <button type="button" className="primary-button" onClick={handleJobMatch} disabled={isMatching}>
                {isMatching ? 'Calculating match…' : 'Calculate skill match'}
              </button>
            </div>
            {jobError && <p className="form-error" role="alert">{jobError}</p>}
          </div>
        </WorkspaceCard>

        {jobMatch && (
          <WorkspaceCard
            titleId="job-match-result-title"
            title="Match result"
            description="Evidence is pulled from your resume and compared with the skills this role expects."
            icon={(
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <circle cx="12" cy="12" r="8.5" />
                <circle cx="12" cy="12" r="4.5" />
                <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
              </svg>
            )}
            aside={<span className="ws-badge is-ai" aria-label={`${jobMatch.match_percentage}% estimated match`}>Deterministic score</span>}
          >
            <div className="match-score-panel" aria-live="polite">
              <div className="match-score-number" aria-hidden="true">
                {jobMatch.match_percentage}<span>%</span>
              </div>
              <div className="match-score-copy">
                <h3>Estimated match</h3>
                <p>{jobMatch.scoring_explanation}</p>
                <div className="score-track" aria-hidden="true">
                  <span style={{ width: `${matchPercent}%` }} />
                </div>
                <p className="match-score-legend">
                  {jobMatch.matched_skills.length} matched · {jobMatch.missing_or_unverified_skills.length} missing or unverified
                </p>
              </div>
            </div>

            <div className="insight-columns">
              <section aria-labelledby="job-match-skills-title">
                <h3 id="job-match-skills-title">Matched skills</h3>
                {jobMatch.matched_skills.length > 0 ? (
                  <ul className="evidence-list">
                    {jobMatch.matched_skills.map((item) => (
                      <li key={item.name}>
                        <strong>{item.name}</strong>
                        <span>{item.evidence}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted-copy">No required skills were matched to resume evidence.</p>
                )}
              </section>
              <section aria-labelledby="job-match-gaps-title">
                <h3 id="job-match-gaps-title">Missing or unverified</h3>
                {jobMatch.missing_or_unverified_skills.length > 0 ? (
                  <ul className="gap-list">
                    {jobMatch.missing_or_unverified_skills.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                ) : (
                  <p className="muted-copy">No gaps found in this role&apos;s skill catalog.</p>
                )}
              </section>
            </div>
          </WorkspaceCard>
        )}
      </div>
    </section>
  )
}
