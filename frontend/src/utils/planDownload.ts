import type { CareerPlanResponse } from '../services/api'

export function buildPlanFilename(roleTitle: string): string {
  const slug = roleTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `career-plan-${slug || 'plan'}.pdf`
}

async function createPlanDocument(plan: CareerPlanResponse) {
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

  writeLines(`${plan.role_title} - Weekly Career Plan`, { size: 18, style: 'bold', gap: 4 })
  writeLines('Generated with Hermes AI Career Assistant (local)', { size: 9, muted: true, gap: 6 })
  writeLines(
    `${plan.total_weeks} week${plan.total_weeks === 1 ? '' : 's'} at ${plan.weekly_hours} study hour${plan.weekly_hours === 1 ? '' : 's'} per week`,
    { size: 10, muted: true, gap: 8 },
  )
  writeLines(plan.explanation, { size: 10, muted: true, gap: 16 })

  plan.tasks.forEach((task) => {
    ensureSpace(90)
    writeLines(
      `Week ${task.week}: ${task.title}${task.focus ? ` - ${task.focus}` : ''}${task.focus_gap ? ' (focus gap)' : ''}`,
      { size: 12, style: 'bold', gap: 2 },
    )
    writeLines(`Study time: ${task.study_hours} hour${task.study_hours === 1 ? '' : 's'} this week`, {
      size: 9,
      muted: true,
      gap: 6,
    })
    writeLines(task.objective, { size: 10.5, gap: 6 })
    writeLines('Practice:', { size: 10, style: 'bold', gap: 2 })
    writeLines(task.practice, { size: 10, indent: 12, gap: 6 })
    if (task.deliverable) {
      writeLines('Deliverable:', { size: 10, style: 'bold', gap: 2 })
      writeLines(task.deliverable, { size: 10, indent: 12, gap: 6 })
    }
    y += 12
  })

  return doc
}

export async function buildPlanPdf(plan: CareerPlanResponse): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await createPlanDocument(plan)
  const output = doc.output('arraybuffer') as ArrayBuffer
  return new Uint8Array(output)
}

export async function downloadPlanPdf(plan: CareerPlanResponse): Promise<void> {
  const bytes = await buildPlanPdf(plan)
  const blob = new Blob([bytes], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = buildPlanFilename(plan.role_title)
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}
