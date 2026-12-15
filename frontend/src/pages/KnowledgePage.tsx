import { useWorkspace } from '../workspace/context'
import NavIcon from '../components/NavIcon'
import PageHero from '../components/PageHero'
import WorkspaceCard from '../components/WorkspaceCard'

export default function KnowledgePage() {
  const { ragQuestion, setRagQuestion, ragResult, ragError, isQueryingRag, handleRagQuery } = useWorkspace()
  const sourceCount = ragResult?.sources.length ?? 0
  const hasQuestion = ragQuestion.trim().length > 0

  return (
    <section className="page workspace-page" aria-labelledby="knowledge-title">
      <PageHero
        titleId="knowledge-title"
        eyebrow="Career Q&A"
        title="Ask a career question"
        description="Get an answer grounded in your local career notes. MiniLM retrieves the relevant passages, Qwen writes the response, and source titles stay visible."
        panelTitle="Answer pipeline"
        points={[
          {
            label: 'Your question',
            value: isQueryingRag ? 'Searching local notes…' : hasQuestion ? 'Ready to send' : 'Waiting for a question',
            tone: hasQuestion ? 'good' : 'neutral',
          },
          { label: 'Retrieval', value: 'MiniLM finds relevant local notes' },
          {
            label: 'Sources',
            value: ragResult
              ? sourceCount > 0
                ? `${sourceCount} local source${sourceCount === 1 ? '' : 's'} cited`
                : 'No supporting source found'
              : 'Shown with every answer',
            tone: ragResult ? (sourceCount > 0 ? 'good' : 'bad') : 'neutral',
          },
        ]}
        panelFooter="Answers use your local notes only — no web search."
      />

      <div className="workspace-stack">
        <WorkspaceCard
          titleId="knowledge-question-title"
          title="Your question"
          description="Ask about SQL, Python, interviews, resumes, or projects."
          icon={<NavIcon routeId="knowledge" />}
        >
          <div className="ws-form">
            <div className="field-group">
              <label htmlFor="rag-question">Question</label>
              <textarea
                id="rag-question"
                value={ragQuestion}
                onChange={(event) => setRagQuestion(event.target.value)}
                placeholder="Ask about SQL, Python, interviews, resumes, or projects…"
              />
            </div>
            <div className="form-actions">
              <button type="button" className="primary-button" onClick={handleRagQuery} disabled={isQueryingRag}>
                {isQueryingRag ? 'Searching local notes…' : 'Answer from local notes'}
              </button>
            </div>
            {ragError && <p className="form-error" role="alert">{ragError}</p>}
          </div>
        </WorkspaceCard>

        {ragResult && (
          <WorkspaceCard
            titleId="knowledge-answer-title"
            title="Answer"
            description="Relevant local notes are retrieved with MiniLM, then supplied to Qwen."
            icon={(
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M5 5h14v10H9l-4 4z" />
                <path d="M9 9h6M9 12h4" />
              </svg>
            )}
            aside={<span className="ws-badge is-ai">Grounded locally</span>}
          >
            <div className="answer-prose" aria-live="polite">
              <p>{ragResult.answer}</p>
            </div>
            <section className="answer-sources" aria-labelledby="knowledge-sources-title">
              <h3 id="knowledge-sources-title">Retrieved sources</h3>
              {ragResult.sources.length > 0 ? (
                <ol className="source-list">
                  {ragResult.sources.map((source) => <li key={source}>{source}</li>)}
                </ol>
              ) : (
                <p className="muted-copy">No supporting local source was found.</p>
              )}
            </section>
          </WorkspaceCard>
        )}
      </div>
    </section>
  )
}
