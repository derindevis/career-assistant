import type { FormEvent } from 'react'

export type AuthMode = 'login' | 'register'

type AuthScreenProps = {
  mode: AuthMode
  username: string
  password: string
  error: string
  isAuthenticating: boolean
  onModeChange: (mode: AuthMode) => void
  onUsernameChange: (value: string) => void
  onPasswordChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

const highlights = [
  { title: 'Resume Analysis', description: 'Upload a text-based PDF and review evidence-based skills.' },
  { title: 'Job Match', description: 'Compare your resume against an entry-level role.' },
  { title: 'Interview Practice', description: 'Practise typed answers and receive rubric-based feedback.' },
  { title: 'Career Roadmap', description: 'Follow practical next steps based on skill gaps.' },
]

export default function AuthScreen({ mode, username, password, error, isAuthenticating, onModeChange, onUsernameChange, onPasswordChange, onSubmit }: AuthScreenProps) {
  return (
    <main className="app-shell landing-shell">
      <section className="hero auth-hero" aria-labelledby="auth-title">
        <div className="auth-intro">
          <p className="eyebrow">Hermes AI Career Assistant</p>
          <h1 id="auth-title">Your private career workspace</h1>
          <p className="hero-copy">
            {mode === 'login'
              ? 'Sign in to continue with your resumes, plans, and practice history.'
              : 'Create an account to keep resumes, plans, and practice history separate.'}
          </p>
          <p className="hero-note">Everything runs on this machine — resumes, plans, and history stay local.</p>
        </div>

        <form className="upload-card auth-card" onSubmit={onSubmit} noValidate>
          <div className="auth-tabs" role="group" aria-label="Account access mode">
            <button type="button" className="auth-tab" aria-pressed={mode === 'register'} onClick={() => onModeChange('register')}>Create account</button>
            <button type="button" className="auth-tab" aria-pressed={mode === 'login'} onClick={() => onModeChange('login')}>Sign in</button>
          </div>
          <label htmlFor="auth-username">Username</label>
          <input id="auth-username" type="text" name="username" value={username} onChange={(event) => onUsernameChange(event.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Your username" />
          <label htmlFor="auth-password">Password</label>
          <input id="auth-password" type="password" name="password" value={password} onChange={(event) => onPasswordChange(event.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'} />
          {mode === 'register' && <p className="auth-hint">Choose 3–48 letters, numbers, dots, underscores, or hyphens. Your data stays local.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="primary-button" disabled={isAuthenticating}>{isAuthenticating ? 'Please wait…' : mode === 'register' ? 'Create secure account' : 'Sign in'}</button>
        </form>
      </section>

      <section className="features landing-features" aria-labelledby="landing-features-title">
        <div className="section-heading">
          <p className="eyebrow">Product overview</p>
          <h2 id="landing-features-title">What the workspace includes</h2>
          <p className="section-copy">Nine focused pages, one local workspace — no account data leaves your machine.</p>
        </div>
        <div className="feature-grid">
          {highlights.map((highlight, index) => (
            <article className="feature-card" key={highlight.title}>
              <span className="feature-number">0{index + 1}</span>
              <h3>{highlight.title}</h3>
              <p>{highlight.description}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}
