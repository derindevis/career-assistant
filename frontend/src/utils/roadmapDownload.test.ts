import { describe, expect, it } from 'vitest'
import { buildRoadmapFilename, buildRoadmapPdf } from './roadmapDownload'

const sampleRoadmap = {
  role_title: 'Python Developer (entry level)',
  note: 'Work through the stages in order.',
  personalized: true,
  stages: [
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

describe('roadmap download', () => {
  it('builds a safe pdf filename from the role title', () => {
    expect(buildRoadmapFilename('Python Developer (entry level)')).toBe('career-roadmap-python-developer-entry-level.pdf')
    expect(buildRoadmapFilename('***')).toBe('career-roadmap-plan.pdf')
  })

  it('builds a valid pdf containing the roadmap content', async () => {
    const bytes = await buildRoadmapPdf(sampleRoadmap)
    const text = new TextDecoder('latin1').decode(bytes)
    expect(text.startsWith('%PDF-')).toBe(true)
    expect(text).toContain('Career Roadmap')
    expect(text).toContain('Personalized with local Qwen')
    expect(text).toContain('Stage 1: SQL \\(focus gap\\)')
    expect(text).toContain('A SQL workbook with ten queries.')
    expect(text).toContain('Based on local notes:')
    expect(text).toContain('SQL fundamentals')
  })
})
