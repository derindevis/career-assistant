import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import AuthScreen from './AuthScreen'
import ChangePasswordCard from './ChangePasswordCard'

const noop = vi.fn()

function renderAuth(overrides: Partial<Parameters<typeof AuthScreen>[0]> = {}) {
  return renderToStaticMarkup(
    <AuthScreen
      mode="register"
      username="asha.dev"
      password=""
      error=""
      isAuthenticating={false}
      onModeChange={noop}
      onUsernameChange={noop}
      onPasswordChange={noop}
      onSubmit={noop}
      {...overrides}
    />,
  )
}

describe('AuthScreen', () => {
  it('renders the registration form with accessible labels and mode tabs', () => {
    const markup = renderAuth()
    expect(markup).toContain('Your private career workspace')
    expect(markup).toContain('for="auth-username"')
    expect(markup).toContain('for="auth-password"')
    expect(markup).toContain('value="asha.dev"')
    expect(markup).toContain('Create secure account')
    expect(markup).toContain('aria-pressed="true"')
    expect(markup).toContain('Your data stays local.')
    expect(markup).toContain('What the workspace includes')
    expect(markup).toContain('Resume Analysis')
    expect(markup).toContain('Career Roadmap')
  })

  it('switches copy and autocomplete for sign-in mode', () => {
    const markup = renderAuth({ mode: 'login' })
    expect(markup).toContain('autoComplete="current-password"')
    expect(markup).toContain('>Sign in</button>')
    expect(markup).not.toContain('auth-hint')
  })

  it('shows an error alert and disables the submit button while authenticating', () => {
    const markup = renderAuth({ error: 'Invalid username or password.', isAuthenticating: true })
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('Invalid username or password.')
    expect(markup).toContain('disabled=""')
  })
})

describe('ChangePasswordCard', () => {
  it('renders the change-password form fields', () => {
    const markup = renderToStaticMarkup(<ChangePasswordCard />)
    expect(markup).toContain('for="current-password"')
    expect(markup).toContain('for="new-password"')
    expect(markup).toContain('for="confirm-password"')
    expect(markup).toContain('Update password')
  })
})
