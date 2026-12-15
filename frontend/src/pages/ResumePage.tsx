import { useWorkspace } from '../workspace/context'
import NavIcon from '../components/NavIcon'
import PageHero from '../components/PageHero'
import WorkspaceCard from '../components/WorkspaceCard'

export default function ResumePage() {
  const {
    selectedResume, setSelectedResume, resumeResult, resumeError, isUploading, handleResumeUpload,
    refreshInterviewSetup, analysis, analysisError, isAnalysing, handleAnalysis,
  } = useWorkspace()

  const hasExtractedText = resumeResult?.extraction_status === 'extracted'

  async function handleUpload() {
    const result = await handleResumeUpload()
    if (result) void refreshInterviewSetup()
  }

  return (
    <section className="page workspace-page" aria-labelledby="resume-title">
      <PageHero
        titleId="resume-title"
        eyebrow="Resume analysis"
        title="Upload a text-based PDF"
        description="Turn your resume into evidence you can use. Text is extracted locally, then Qwen maps each skill to proof from your own work."
        panelTitle="Resume progress"
        points={[
          {
            label: 'Resume file',
            value: selectedResume ? selectedResume.name : resumeResult ? resumeResult.filename : 'Waiting for a PDF',
            tone: resumeResult ? 'good' : 'neutral',
          },
          {
            label: 'Text extraction',
            value: hasExtractedText ? `${resumeResult.character_count} characters ready` : resumeResult ? 'No selectable text' : 'Not extracted yet',
            tone: hasExtractedText ? 'good' : resumeResult ? 'bad' : 'neutral',
          },
          {
            label: 'Evidence analysis',
            value: analysis ? 'Analysis ready' : 'Not analysed yet',
            tone: analysis ? 'good' : 'neutral',
          },
        ]}
        panelFooter="One PDF up to 5 MB · A new upload replaces the active local resume."
      />

      <div className="workspace-stack">
        <WorkspaceCard
          titleId="resume-upload-title"
          title="Resume file"
          description="Choose a text-based PDF. Scanned images without selectable text cannot be read."
          icon={<NavIcon routeId="resume" />}
        >
          <div className="ws-form">
            <div className="field-group">
              <label htmlFor="resume-file">Resume PDF</label>
              <input
                id="resume-file"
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
              <button type="button" className="primary-button" onClick={handleUpload} disabled={isUploading}>
                {isUploading ? 'Extracting text…' : 'Upload and extract text'}
              </button>
            </div>
            {resumeError && <p className="form-error" role="alert">{resumeError}</p>}
            {resumeResult && (
              <div className="result-block" aria-live="polite">
                <div className="result-head">
                  <span className={`ws-status-icon${hasExtractedText ? ' is-good' : ' is-warn'}`} aria-hidden="true">
                    {hasExtractedText ? '✓' : '!'}
                  </span>
                  <div>
                    <h3>{hasExtractedText ? 'Text extracted' : 'No selectable text found'}</h3>
                    <p>{resumeResult.message}</p>
                  </div>
                </div>
                {hasExtractedText && (
                  <>
                    <p className="result-meta">{resumeResult.character_count} characters extracted</p>
                    <pre className="text-preview">{resumeResult.text_preview}</pre>
                    <div className="form-actions">
                      <button type="button" className="primary-button" onClick={handleAnalysis} disabled={isAnalysing}>
                        {isAnalysing ? 'Analysing locally…' : 'Analyse with local Qwen'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            {analysisError && <p className="form-error" role="alert">{analysisError}</p>}
          </div>
        </WorkspaceCard>

        {analysis && (
          <WorkspaceCard
            titleId="resume-analysis-title"
            title="Evidence-based analysis"
            description="Skills are only counted when your resume shows proof of them."
            icon={(
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M12 3l1.9 4.6L18.5 9l-4.6 1.9L12 15.5l-1.9-4.6L5.5 9l4.6-1.4z" />
                <path d="M18.5 15.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" />
              </svg>
            )}
            aside={<span className="ws-badge is-ai">Local Qwen</span>}
          >
            <section className="analysis-summary" aria-live="polite">
              <p>{analysis.summary}</p>
            </section>
            <div className="analysis-columns">
              <section aria-labelledby="resume-skills-title">
                <h3 id="resume-skills-title">Technical and other skills</h3>
                {analysis.skills.length > 0 ? (
                  <ul className="evidence-list">
                    {analysis.skills.map((skill) => (
                      <li key={`${skill.name}-${skill.evidence}`}>
                        <strong>{skill.name}</strong>
                        <span>{skill.evidence}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted-copy">No skills with resume evidence were found yet.</p>
                )}
              </section>
              <section aria-labelledby="resume-improvement-title">
                <h3 id="resume-improvement-title">Improvement areas</h3>
                <ul className="plain-list">
                  {analysis.improvement_areas.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </section>
            </div>
          </WorkspaceCard>
        )}
      </div>
    </section>
  )
}
