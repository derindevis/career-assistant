import { describe, expect, it } from 'vitest'
import { buildPlanFilename, buildPlanPdf } from './planDownload'

const samplePlan = {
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

describe('plan download', () => {
  it('builds a safe pdf filename from the role title', () => {
    expect(buildPlanFilename('Python Developer (entry level)')).toBe('career-plan-python-developer-entry-level.pdf')
    expect(buildPlanFilename('***')).toBe('career-plan-plan.pdf')
  })

  it('builds a valid pdf containing the plan content', async () => {
    const bytes = await buildPlanPdf(samplePlan)
    const text = new TextDecoder('latin1').decode(bytes)
    expect(text.startsWith('%PDF-')).toBe(true)
    expect(text).toContain('Weekly Career Plan')
    expect(text).toContain('Week 1: SQL - Learn and apply \\(focus gap\\)')
    expect(text).toContain('A SQL workbook with ten queries.')
    expect(text).toContain('Week 2: Git - Learn and apply')
  })
})
