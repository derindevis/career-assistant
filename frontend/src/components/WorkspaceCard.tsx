import type { ReactNode } from 'react'

type WorkspaceCardProps = {
  titleId?: string
  title: ReactNode
  description?: ReactNode
  icon?: ReactNode
  aside?: ReactNode
  children: ReactNode
  className?: string
  muted?: boolean
}

export default function WorkspaceCard({
  titleId,
  title,
  description,
  icon,
  aside,
  children,
  className = '',
  muted = false,
}: WorkspaceCardProps) {
  return (
    <section
      className={`ws-card${muted ? ' is-muted' : ''}${className ? ` ${className}` : ''}`}
      aria-labelledby={titleId}
    >
      <header className="ws-card-head">
        {icon && <span className="ws-card-icon" aria-hidden="true">{icon}</span>}
        <div className="ws-card-heading">
          <h2 id={titleId}>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {aside && <div className="ws-card-aside">{aside}</div>}
      </header>
      <div className="ws-card-body">{children}</div>
    </section>
  )
}
