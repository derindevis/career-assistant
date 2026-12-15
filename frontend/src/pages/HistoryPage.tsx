import { useEffect } from 'react'
import { useWorkspace } from '../workspace/context'
import NavIcon from '../components/NavIcon'
import PageHero from '../components/PageHero'
import WorkspaceCard from '../components/WorkspaceCard'

export default function HistoryPage() {
  const { history, selectedHistory, historyError, isLoadingHistory, isOpeningHistory, loadHistory, openHistory } = useWorkspace()

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  return (
    <section className="page workspace-page" aria-labelledby="history-title">
      <PageHero
        titleId="history-title"
        eyebrow="History"
        title="Saved local sessions"
        description="Results persist in the local SQLite database. Open a saved session to see what it contains."
        panelTitle="History snapshot"
        points={[
          {
            label: 'Saved sessions',
            value: isLoadingHistory ? 'Loading…' : `${history.length} loaded`,
            tone: !isLoadingHistory && history.length > 0 ? 'good' : 'neutral',
          },
          { label: 'Storage', value: 'Local SQLite database' },
          { label: 'Visibility', value: 'Private to this account', tone: 'good' },
        ]}
        panelFooter="Analyse a resume, match a job, or create a plan to start a session."
      />

      <div className="workspace-stack" aria-busy={isLoadingHistory}>
        <WorkspaceCard
          titleId="history-sessions-title"
          title="Recent sessions"
          description="Results are stored locally and loaded on demand."
          icon={<NavIcon routeId="history" />}
          aside={(
            <button type="button" className="secondary-button" onClick={() => void loadHistory()} disabled={isLoadingHistory}>
              {isLoadingHistory ? 'Loading session history…' : 'Refresh session history'}
            </button>
          )}
        >
          {historyError && <p className="form-error" role="alert">{historyError}</p>}
          {!isLoadingHistory && !historyError && history.length === 0 && (
            <div className="empty-state">
              <span className="empty-state-icon" aria-hidden="true"><NavIcon routeId="history" /></span>
              <h3>No sessions have been saved yet</h3>
              <p>Analyse a resume, match a job, or create a plan to start recording history.</p>
            </div>
          )}
          {history.length > 0 && (
            <ul className="history-list">
              {history.map((item) => {
                const isActive = selectedHistory?.id === item.id
                return (
                  <li key={item.id}>
                    <button
                      className={`history-button${isActive ? ' is-active' : ''}`}
                      type="button"
                      onClick={() => void openHistory(item.id)}
                      disabled={isOpeningHistory}
                      aria-current={isActive ? 'true' : undefined}
                    >
                      <span className="history-item-mark" aria-hidden="true"><NavIcon routeId="history" /></span>
                      <span className="history-item-copy">
                        <span className="history-item-title">{item.selected_role || item.title}</span>
                        <span className="history-item-date">{new Date(item.created_at * 1000).toLocaleString()}</span>
                      </span>
                      <span className="history-item-arrow" aria-hidden="true">→</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </WorkspaceCard>

        {selectedHistory && (
          <WorkspaceCard
            titleId="history-detail-title"
            title={selectedHistory.selected_role || selectedHistory.title}
            description={`Saved ${new Date(selectedHistory.created_at * 1000).toLocaleString()}`}
            icon={(
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M4 12a8 8 0 1 0 2.6-5.9" />
                <path d="M4 4v4h4M12 8v5l3 2" />
              </svg>
            )}
            aside={<span className="ws-badge is-ai">Session detail</span>}
          >
            <div className="history-detail" aria-live="polite">
              <div className="history-stats-grid">
                <div><strong>{selectedHistory.resume_analyses.length}</strong><span>Resume analyses</span></div>
                <div><strong>{selectedHistory.job_matches.length}</strong><span>Job matches</span></div>
                <div><strong>{selectedHistory.interview_results.length}</strong><span>Interview results</span></div>
                <div><strong>{selectedHistory.roadmaps.length}</strong><span>Roadmaps</span></div>
                <div><strong>{selectedHistory.career_plans.length}</strong><span>Career plans</span></div>
              </div>
              <p className="history-summary">
                {selectedHistory.resume_analyses.length} resume analysis, {selectedHistory.job_matches.length} job match,{' '}
                {selectedHistory.interview_results.length} interview result, {selectedHistory.roadmaps.length} roadmap, and{' '}
                {selectedHistory.career_plans.length} career plan record(s) saved.
              </p>
            </div>
          </WorkspaceCard>
        )}
      </div>
    </section>
  )
}
