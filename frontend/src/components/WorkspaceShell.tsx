import type { ReactNode } from 'react'
import type { RouteId } from '../router'
import AppSidebar from './AppSidebar'

type WorkspaceShellProps = {
  routeId: RouteId
  account: string
  isMenuOpen: boolean
  onToggleMenu: () => void
  onCloseMenu: () => void
  onNavigate: (path: string) => void
  onSignOut: () => void
  children: ReactNode
}

export default function WorkspaceShell({
  routeId,
  account,
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  onNavigate,
  onSignOut,
  children,
}: WorkspaceShellProps) {
  return (
    <div className="workspace-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <AppSidebar
        routeId={routeId}
        account={account}
        isOpen={isMenuOpen}
        onClose={onCloseMenu}
        onNavigate={onNavigate}
        onSignOut={onSignOut}
      />
      <div className="workspace-main">
        <header className="topbar">
          <button
            type="button"
            className="icon-button"
            aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMenuOpen}
            aria-controls="app-sidebar"
            onClick={onToggleMenu}
          >
            {isMenuOpen ? (
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
          <span className="brand-text">Career Assistant</span>
          <span className="topbar-spacer" />
          <span className="topbar-account" title={account}>{account}</span>
          <button type="button" className="link-button" onClick={onSignOut}>Sign out</button>
        </header>
        <main id="main-content" className="page-container" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  )
}
