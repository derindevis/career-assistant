import type { RouteId } from '../router'

const ICON_PATHS: Record<RouteId, string[]> = {
  overview: ['M4 5h7v7H4z', 'M13 5h7v7h-7z', 'M4 14h7v5H4z', 'M13 14h7v5h-7z'],
  resume: ['M7 3h7l4 4v14H7z', 'M14 3v4h4', 'M10 12h5', 'M10 16h5'],
  'job-match': ['M4 8h16v12H4z', 'M9 8V5h6v3', 'M4 13h16'],
  interview: ['M5 5h14v10H9l-4 4z', 'M9 9h6', 'M9 12h4'],
  knowledge: ['M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z', 'M17 7h2v13H8'],
  roadmap: ['M5 19V6', 'M5 9h9l-2-2', 'M5 15h11l-2-2', 'M5 19h7'],
  planner: ['M5 4h14v16H5z', 'M5 9h14', 'M9 3v3', 'M15 3v3', 'M9 14l2 2 4-4'],
  history: ['M4 12a8 8 0 1 0 2.6-5.9', 'M4 4v4h4', 'M12 8v5l3 2'],
  account: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M5 20a7 7 0 0 1 14 0'],
}

export default function NavIcon({ routeId }: { routeId: RouteId }) {
  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[routeId].map((path) => <path key={path} d={path} />)}
    </svg>
  )
}
