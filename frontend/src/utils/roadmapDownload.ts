import type { RoadmapResponse } from '../services/api'

export function buildRoadmapFilename(roleTitle: string): string {
  const slug = roleTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `career-roadmap-${slug || 'plan'}.pdf`
}

async function createRoadmapDocument(roadmap: RoadmapResponse) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 48
  const maxWidth = pageWidth - margin * 2
  let y = margin

  function ensureSpace(height: number) {
    if (y + height > pageHeight - margin) {
      doc.addPage()
      y = margin
    }
  }

  function writeLines(
    text: string,
    options: { size: number; style?: 'normal' | 'bold'; indent?: number; gap?: number; muted?: boolean },
  ) {
    const indent = options.indent ?? 0
    doc.setFont('helvetica', options.style ?? 'normal')
    doc.setFontSize(options.size)
    if (options.muted) doc.setTextColor(100, 110, 130)
    else doc.setTextColor(24, 33, 47)
    const lines = doc.splitTextToSize(text, maxWidth - indent) as string[]
    const lineHeight = options.size * 1.35
    for (const line of lines) {
      ensureSpace(lineHeight)
      doc.text(line, margin + indent, y)
      y += lineHeight
    }
    y += options.gap ?? 0
  }

  writeLines(`${roadmap.role_title} - Career Roadmap`, { size: 18, style: 'bold', gap: 4 })
  writeLines(
    roadmap.personalized
      ? 'Personalized with local Qwen from resume skills, gaps, and local notes'
      : 'Generated with Hermes AI Career Assistant (local)',
    { size: 9, muted: true, gap: 12 },
  )
  writeLines(roadmap.note, { size: 10, muted: true, gap: 16 })

  roadmap.stages.forEach((stage, index) => {
    ensureSpace(80)
    writeLines(`Stage ${index + 1}: ${stage.topic}${stage.highlighted ? ' (focus gap)' : ''}`, {
      size: 13,
      style: 'bold',
      gap: 2,
    })
    if (stage.estimated_time) {
      writeLines(`Estimated time: ${stage.estimated_time}`, { size: 9, muted: true, gap: 6 })
    }
    writeLines(stage.objective, { size: 10.5, gap: 6 })
    if (stage.key_concepts.length > 0) {
      writeLines('What to learn:', { size: 10, style: 'bold', gap: 2 })
      stage.key_concepts.forEach((concept) => writeLines(`- ${concept}`, { size: 10, indent: 12, gap: 1 }))
      y += 6
    }
    writeLines('Practice:', { size: 10, style: 'bold', gap: 2 })
    writeLines(stage.suggested_practice, { size: 10, indent: 12, gap: 6 })
    if (stage.deliverable) {
      writeLines('Portfolio proof:', { size: 10, style: 'bold', gap: 2 })
      writeLines(stage.deliverable, { size: 10, indent: 12, gap: 6 })
    }
    if (stage.sources.length > 0) {
      writeLines('Based on local notes:', { size: 10, style: 'bold', gap: 2 })
      writeLines(stage.sources.join(', '), { size: 10, indent: 12, gap: 6 })
    }
    y += 12
  })

  return doc
}

export async function buildRoadmapPdf(roadmap: RoadmapResponse): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await createRoadmapDocument(roadmap)
  const output = doc.output('arraybuffer') as ArrayBuffer
  return new Uint8Array(output)
}

export async function downloadRoadmapPdf(roadmap: RoadmapResponse): Promise<void> {
  const bytes = await buildRoadmapPdf(roadmap)
  const blob = new Blob([bytes], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = buildRoadmapFilename(roadmap.role_title)
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}
