import type { MouseEvent } from 'react'
import { NAV_GROUPS, NAV_LINKS, type RouteId } from '../router'
import NavIcon from './NavIcon'

type AppSidebarProps = {
  routeId: RouteId
  account: string
  isOpen: boolean
  onClose: () => void
  onNavigate: (path: string) => void
  onSignOut: () => void
}

function isModifiedClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
}

export default function AppSidebar({ routeId, account, isOpen, onClose, onNavigate, onSignOut }: AppSidebarProps) {
  const initial = account.trim().charAt(0).toUpperCase() || '?'

  return (
    <>
      <div
        className={`sidebar-backdrop${isOpen ? ' is-open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside id="app-sidebar" className={`sidebar${isOpen ? ' is-open' : ''}`} aria-label="Workspace navigation">
        <div className="sidebar-header">
          <a
            className="brand"
            href="/"
            onClick={(event) => {
              if (isModifiedClick(event)) return
              event.preventDefault()
              onNavigate('/')
              onClose()
            }}
          >
            <span className="brand-mark" aria-hidden="true">H</span>
            <span className="brand-text">Career Assistant</span>
          </a>
          <button type="button" className="icon-button sidebar-close" onClick={onClose} aria-label="Close navigation menu">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group}>
              <p className="nav-group-label">{group}</p>
              {NAV_LINKS.filter((link) => link.group === group).map((link) => (
                <a
                  key={link.id}
                  href={link.path}
                  className="nav-link"
                  aria-current={routeId === link.id ? 'page' : undefined}
                  onClick={(event) => {
                    if (isModifiedClick(event)) return
                    event.preventDefault()
                    onNavigate(link.path)
                    onClose()
                  }}
                >
                  <NavIcon routeId={link.id} />
                  <span>{link.label}</span>
                </a>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="account-chip">
            <span className="account-avatar" aria-hidden="true">{initial}</span>
            <span className="account-details">
              <span className="account-name">{account}</span>
              <span className="account-sub">Signed in</span>
            </span>
          </div>
          <button type="button" className="ghost-button" onClick={onSignOut}>Sign out</button>
        </div>
      </aside>
    </>
  )
}
