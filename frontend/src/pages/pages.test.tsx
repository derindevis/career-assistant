import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import AccountPage from './AccountPage'
import HistoryPage from './HistoryPage'
import InterviewPage, { InterviewEvaluationFeedback } from './InterviewPage'
import type { InterviewEvaluationResponse } from '../services/api'
import JobMatchPage from './JobMatchPage'
import KnowledgePage from './KnowledgePage'
import OverviewPage from './OverviewPage'
import PlannerPage, { PlannerView } from './PlannerPage'
import ResumePage from './ResumePage'
import RoadmapPage, { RoadmapView } from './RoadmapPage'
import WorkspaceProvider from '../workspace/WorkspaceProvider'

function renderInsideWorkspace(node: ReactNode) {
  return renderToStaticMarkup(<WorkspaceProvider>{node}</WorkspaceProvider>)
}

describe('workspace pages', () => {
  it('renders each feature on its own page with a distinct heading', () => {
    const pages = [
      { node: <ResumePage />, heading: 'Upload a text-based PDF' },
      { node: <JobMatchPage />, heading: 'Compare against a role' },
      { node: <InterviewPage />, heading: 'Got a resume?' },
      { node: <KnowledgePage />, heading: 'Ask a career question' },
      { node: <RoadmapPage />, heading: 'Your step-by-step roadmap' },
      { node: <PlannerPage />, heading: 'Turn gaps into weekly actions' },
      { node: <HistoryPage />, heading: 'Saved local sessions' },
      {
        node: <AccountPage account="asha.dev" sessionExpiresAt={null} onSessionRefreshed={() => undefined} />,
        heading: 'Signed in as asha.dev',
      },
    ]

    for (const page of pages) {
      const markup = renderInsideWorkspace(page.node)
      expect(markup).toContain(page.heading)
      expect(markup).toContain('class="page')
      expect(markup).not.toContain('career workspace')
    }
  })

  it('links the overview to every other page', () => {
    const markup = renderInsideWorkspace(
      <OverviewPage account="asha.dev" connectionState="connected" health={{ status: 'ok', service: 'hermes-api' }} connectionError="" onNavigate={() => undefined} />,
    )
    for (const path of ['/resume', '/job-match', '/interview', '/knowledge', '/roadmap', '/planner', '/history', '/account']) {
      expect(markup).toContain(`href="${path}"`)
    }
    expect(markup).toContain('Career preparation workspace')
    expect(markup).toContain('Start interview practice')
    expect(markup).toContain('Your three-step prep')
  })

  it('keeps the password form on the account page', () => {
    const markup = renderInsideWorkspace(
      <AccountPage account="asha.dev" sessionExpiresAt={null} onSessionRefreshed={() => undefined} />,
    )
    expect(markup).toContain('for="current-password"')
    expect(markup).toContain('Update password')
  })

  it('hides empty interview feedback sections', () => {
    const evaluation: InterviewEvaluationResponse = {
      score: 5,
      rubric: { technical_correctness: 2, relevance: 1, conceptual_understanding: 1, completeness: 1 },
      strengths: [],
      missing_concepts: [],
      reference_answer_outline: ['Create an empty result list', 'Return the result list'],
      improvements: [],
      disclaimer: 'AI-generated practice feedback; not an official hiring score.',
    }
    const markup = renderToStaticMarkup(<InterviewEvaluationFeedback evaluation={evaluation} />)
    expect(markup).toContain('5/10 practice score')
    expect(markup).toContain('Reference-answer outline')
    expect(markup).not.toContain('Strengths')
    expect(markup).not.toContain('Missing concepts')
    expect(markup).not.toContain('Improve next')
  })

  it('shows populated interview feedback sections', () => {
    const evaluation: InterviewEvaluationResponse = {
      score: 5,
      rubric: { technical_correctness: 2, relevance: 2, conceptual_understanding: 1, completeness: 0 },
      strengths: ['Checks that the input is a list'],
      missing_concepts: ['squared_list is appended to before it is initialised'],
      reference_answer_outline: ['Create an empty result list', 'Return the result list'],
      improvements: ['Initialise squared_list before the loop'],
      disclaimer: 'AI-generated practice feedback; not an official hiring score.',
    }
    const markup = renderToStaticMarkup(<InterviewEvaluationFeedback evaluation={evaluation} />)
    expect(markup).toContain('Strengths')
    expect(markup).toContain('Missing concepts')
    expect(markup).toContain('Improve next')
    expect(markup).toContain('squared_list is appended to before it is initialised')
  })

  it('renders an elaborated roadmap timeline with download action', () => {
    const roadmap = {
      role_title: 'Python Developer (entry level)',
      note: 'Work through the stages in order.',
      personalized: true,
      stages: [
        {
          topic: 'Python',
          objective: 'Write clear, tested Python programs.',
          key_concepts: ['Functions and return values', 'Lists and dictionaries'],
          suggested_practice: 'Build a small command-line tool.',
          deliverable: 'A tested command-line project.',
          estimated_time: '1-2 weeks',
          highlighted: false,
          complete: false,
          sources: ['Python interview fundamentals'],
        },
        {
          topic: 'SQL',
          objective: 'Query relational data confidently.',
          key_concepts: ['SELECT and WHERE', 'INNER JOIN and LEFT JOIN'],
          suggested_practice: 'Write queries against a sample dataset.',
          deliverable: 'A SQL workbook with ten queries.',
          estimated_time: '1-2 weeks',
          highlighted: true,
          complete: false,
          sources: ['SQL fundamentals'],
        },
      ],
    }
    const markup = renderToStaticMarkup(<RoadmapView roadmap={roadmap} />)
    expect(markup).toContain('Download roadmap')
    expect(markup).toContain('Stage 1')
    expect(markup).toContain('What to learn')
    expect(markup).toContain('Portfolio proof')
    expect(markup).toContain('Focus gap')
    expect(markup).toContain('A SQL workbook with ten queries.')
    expect(markup).toContain('Personalized with local AI')
    expect(markup).toContain('Based on local notes:')
    expect(markup).toContain('SQL fundamentals')
  })

  it('renders a weekly plan timeline with focus gaps and download action', () => {
    const plan = {
      role_title: 'Python Developer (entry level)',
      weekly_hours: 5,
      skill_gaps: ['SQL'],
      total_weeks: 2,
      focus_topics: ['SQL'],
      explanation: 'Focus gaps are scheduled first.',
      tasks: [
        {
          week: 1,
          title: 'SQL',
          focus: 'Learn and apply',
          objective: 'Query relational data confidently.',
          practice: 'Write queries against a sample dataset.',
          deliverable: 'A SQL workbook with ten queries.',
          study_hours: 5,
          focus_gap: true,
          status: 'pending',
        },
        {
          week: 2,
          title: 'Git',
          focus: 'Learn and apply',
          objective: 'Track work with clear commits.',
          practice: 'Create a repository and a feature branch.',
          deliverable: 'A clean repository with meaningful commits.',
          study_hours: 5,
          focus_gap: false,
          status: 'pending',
        },
      ],
    }
    const markup = renderToStaticMarkup(<PlannerView plan={plan} />)
    expect(markup).toContain('Download plan')
    expect(markup).toContain('2 weeks')
    expect(markup).toContain('gaps first: SQL')
    expect(markup).toContain('Week 1')
    expect(markup).toContain('Focus gap')
    expect(markup).toContain('Deliverable')
    expect(markup).toContain('A SQL workbook with ten queries.')
  })
})
