import type { ReactNode } from 'react'

export type HeroPoint = {
  label: string
  value: ReactNode
  tone?: 'neutral' | 'good' | 'bad'
}

type PageHeroProps = {
  titleId: string
  eyebrow: string
  title: ReactNode
  description: ReactNode
  panelTitle: string
  points?: HeroPoint[]
  panel?: ReactNode
  panelFooter?: ReactNode
  actions?: ReactNode
}

export function HeroPoints({ points }: { points: HeroPoint[] }) {
  return (
    <ul className="overview-status-list">
      {points.map((point) => (
        <li key={point.label}>
          <span
            className={`overview-status-dot${point.tone === 'good' ? ' is-good' : point.tone === 'bad' ? ' is-bad' : ''}`}
            aria-hidden="true"
          />
          <div>
            <span className="overview-status-label">{point.label}</span>
            <span className="overview-status-value">{point.value}</span>
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function PageHero({
  titleId,
  eyebrow,
  title,
  description,
  panelTitle,
  points,
  panel,
  panelFooter,
  actions,
}: PageHeroProps) {
  return (
    <header className="overview-hero workspace-hero">
      <div className="overview-hero-copy">
        <p className="overview-eyebrow">{eyebrow}</p>
        <h1 id={titleId}>{title}</h1>
        <p className="overview-hero-line">{description}</p>
        {actions && <div className="overview-hero-actions">{actions}</div>}
      </div>
      <aside className="overview-status-panel workspace-hero-panel" aria-label={panelTitle}>
        <p className="overview-status-title">{panelTitle}</p>
        {panel ?? (points ? <HeroPoints points={points} /> : null)}
        {panelFooter && <p className="overview-status-foot">{panelFooter}</p>}
      </aside>
    </header>
  )
}
