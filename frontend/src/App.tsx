import { useCallback, useEffect, useState, type FormEvent } from 'react'
import AuthScreen from './components/AuthScreen'
import WorkspaceShell from './components/WorkspaceShell'
import AccountPage from './pages/AccountPage'
import HistoryPage from './pages/HistoryPage'
import InterviewPage from './pages/InterviewPage'
import JobMatchPage from './pages/JobMatchPage'
import KnowledgePage from './pages/KnowledgePage'
import OverviewPage from './pages/OverviewPage'
import PlannerPage from './pages/PlannerPage'
import ResumePage from './pages/ResumePage'
import RoadmapPage from './pages/RoadmapPage'
import { useRoute, type RouteId } from './router'
import {
  AUTH_EXPIRED_EVENT,
  getBackendHealth,
  getCurrentUser,
  login,
  logout,
  register,
  type HealthResponse,
} from './services/api'
import { validateCredentials } from './services/validation'
import WorkspaceProvider from './workspace/WorkspaceProvider'

type ConnectionState = 'loading' | 'connected' | 'error'

export default function App() {
  const { route, navigate } = useRoute()
  const [connectionState, setConnectionState] = useState<ConnectionState>('loading')
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [connectionError, setConnectionError] = useState('')
  const [account, setAccount] = useState<string | null>(null)
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register')
  const [authUsername, setAuthUsername] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [isAuthenticating, setIsAuthenticating] = useState(false)
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    getBackendHealth(controller.signal)
      .then((result) => {
        setHealth(result)
        setConnectionState('connected')
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setConnectionError('The local backend is unavailable. Start the FastAPI service and refresh.')
          setConnectionState('error')
        }
      })

    return () => controller.abort()
  }, [])

  useEffect(() => {
    function handleAuthExpired() {
      setAccount(null)
      setSessionExpiresAt(null)
      setAuthMode('login')
      setAuthError('Your session has expired. Please sign in again.')
      navigate('/')
    }
    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired)
  }, [navigate])

  useEffect(() => {
    getCurrentUser(false)
      .then((result) => {
        setAccount(result.username)
        setSessionExpiresAt(result.expires_at === null ? null : result.expires_at * 1000)
      })
      .catch(() => undefined)
      .finally(() => setAuthChecking(false))
  }, [])

  useEffect(() => {
    if (!account || sessionExpiresAt === null) return
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
    }, Math.max(0, sessionExpiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [account, sessionExpiresAt])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [route.id])

  useEffect(() => {
    if (!isMenuOpen) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsMenuOpen(false)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMenuOpen])

  const handleNavigate = useCallback((path: string) => {
    setIsMenuOpen(false)
    navigate(path)
  }, [navigate])

  async function handleAuthentication(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    const username = authUsername.trim()
    const validationError = validateCredentials(username, authPassword)
    if (validationError) { setAuthError(validationError); return }
    setIsAuthenticating(true); setAuthError('')
    try {
      const result = authMode === 'register' ? await register(username, authPassword) : await login(username, authPassword)
      setAccount(result.username); setSessionExpiresAt(result.expires_at * 1000); setAuthPassword('')
    } catch (failure) { setAuthError(failure instanceof Error ? failure.message : 'Could not sign in.') } finally { setIsAuthenticating(false) }
  }

  function switchAuthMode(mode: 'login' | 'register') { setAuthMode(mode); setAuthError('') }

  function handleSignOut() {
    void logout()
    setIsMenuOpen(false)
    setAccount(null)
    setSessionExpiresAt(null)
    setAuthMode('login')
    setAuthError('')
    navigate('/')
  }

  if (authChecking) {
    return (
      <main className="app-shell">
        <section className="loading-screen" aria-live="polite">
          <span className="loading-spinner" aria-hidden="true" />
          <p>Checking your secure session…</p>
        </section>
      </main>
    )
  }

  if (!account) return (
    <AuthScreen
      mode={authMode}
      username={authUsername}
      password={authPassword}
      error={authError}
      isAuthenticating={isAuthenticating}
      onModeChange={switchAuthMode}
      onUsernameChange={setAuthUsername}
      onPasswordChange={setAuthPassword}
      onSubmit={handleAuthentication}
    />
  )

  return (
    <WorkspaceProvider account={account}>
      <WorkspaceShell
        routeId={route.id}
        account={account}
        isMenuOpen={isMenuOpen}
        onToggleMenu={() => setIsMenuOpen((open) => !open)}
        onCloseMenu={() => setIsMenuOpen(false)}
        onNavigate={handleNavigate}
        onSignOut={handleSignOut}
      >
        <WorkspacePage
          routeId={route.id}
          navigate={handleNavigate}
          connectionState={connectionState}
          health={health}
          connectionError={connectionError}
          account={account}
          sessionExpiresAt={sessionExpiresAt}
          onSessionRefreshed={(expiresAt) => setSessionExpiresAt(expiresAt)}
        />
      </WorkspaceShell>
    </WorkspaceProvider>
  )
}

type WorkspacePageProps = {
  routeId: RouteId
  navigate: (path: string) => void
  connectionState: ConnectionState
  health: HealthResponse | null
  connectionError: string
  account: string
  sessionExpiresAt: number | null
  onSessionRefreshed: (expiresAtMs: number) => void
}

function WorkspacePage({
  routeId,
  navigate,
  connectionState,
  health,
  connectionError,
  account,
  sessionExpiresAt,
  onSessionRefreshed,
}: WorkspacePageProps) {
  switch (routeId) {
    case 'resume':
      return <ResumePage />
    case 'job-match':
      return <JobMatchPage />
    case 'interview':
      return <InterviewPage />
    case 'knowledge':
      return <KnowledgePage />
    case 'roadmap':
      return <RoadmapPage />
    case 'planner':
      return <PlannerPage />
    case 'history':
      return <HistoryPage />
    case 'account':
      return <AccountPage account={account} sessionExpiresAt={sessionExpiresAt} onSessionRefreshed={onSessionRefreshed} />
    case 'overview':
    default:
      return (
        <OverviewPage
          account={account}
          connectionState={connectionState}
          health={health}
          connectionError={connectionError}
          onNavigate={navigate}
        />
      )
  }
}
