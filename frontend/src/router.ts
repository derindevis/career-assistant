import { useCallback, useEffect, useState } from 'react'

export type RouteId =
  | 'overview'
  | 'resume'
  | 'job-match'
  | 'interview'
  | 'knowledge'
  | 'roadmap'
  | 'planner'
  | 'history'
  | 'account'

export type RouteGroup = 'Workspace' | 'Planning' | 'Account'

export type RouteLink = {
  id: RouteId
  path: string
  label: string
  group: RouteGroup
}

export const NAV_LINKS: RouteLink[] = [
  { id: 'overview', path: '/', label: 'Overview', group: 'Workspace' },
  { id: 'resume', path: '/resume', label: 'Resume', group: 'Workspace' },
  { id: 'job-match', path: '/job-match', label: 'Job Match', group: 'Workspace' },
  { id: 'interview', path: '/interview', label: 'Interview', group: 'Workspace' },
  { id: 'knowledge', path: '/knowledge', label: 'Career Q&A', group: 'Workspace' },
  { id: 'roadmap', path: '/roadmap', label: 'Roadmap', group: 'Planning' },
  { id: 'planner', path: '/planner', label: 'Planner', group: 'Planning' },
  { id: 'history', path: '/history', label: 'History', group: 'Account' },
  { id: 'account', path: '/account', label: 'Account', group: 'Account' },
]

export const NAV_GROUPS: RouteGroup[] = ['Workspace', 'Planning', 'Account']

const OVERVIEW_LINK = NAV_LINKS[0]

export function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '') || '/'
  return NAV_LINKS.some((link) => link.path === trimmed) ? trimmed : OVERVIEW_LINK.path
}

export function routeForPathname(pathname: string): RouteLink {
  const normalized = normalizePathname(pathname)
  return NAV_LINKS.find((link) => link.path === normalized) ?? OVERVIEW_LINK
}

export function useRoute() {
  const [pathname, setPathname] = useState(() => normalizePathname(window.location.pathname))

  useEffect(() => {
    function handlePopState() {
      setPathname(normalizePathname(window.location.pathname))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigate = useCallback((to: string) => {
    const next = normalizePathname(to)
    if (window.location.pathname !== next) {
      window.history.pushState({}, '', next)
    }
    setPathname(next)
  }, [])

  return { route: routeForPathname(pathname), navigate }
}
