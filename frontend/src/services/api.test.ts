import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_EXPIRED_EVENT, changePassword, evaluateInterviewAnswer, generateInterviewQuestions, getCurrentUser, login, logout } from './api'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('api cookie sessions', () => {
  let dispatch: ReturnType<typeof vi.fn>

  beforeEach(() => {
    dispatch = vi.fn()
    vi.stubGlobal('window', {
      dispatchEvent: dispatch,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('logs in with credentials included and returns expiry metadata', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ username: 'asha.dev', expires_in: 3600, expires_at: 1_800_000_000 }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await login('asha.dev', 'a-long-enough-password')
    expect(result.username).toBe('asha.dev')
    expect(result.expires_at).toBe(1_800_000_000)
    const options = fetchMock.mock.calls[0][1] as RequestInit
    expect(options.method).toBe('POST')
    expect(options.credentials).toBe('include')
    expect(options.headers).toEqual({ 'Content-Type': 'application/json' })
  })

  it('formats FastAPI validation error arrays into readable text', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
      detail: [{ msg: 'String should have at least 8 characters' }, { msg: 'Value error, Password must not match your username.' }],
    }, 422)))
    await expect(login('asha.dev', 'short')).rejects.toThrow('String should have at least 8 characters. Password must not match your username.')
  })

  it('does not treat a failed login as an expired session', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ detail: 'Invalid username or password.' }, 401)))
    await expect(login('asha.dev', 'wrong-password')).rejects.toThrow('Invalid username or password.')
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('emits an expiry event when an authenticated request returns 401', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ detail: 'Your sign-in session is invalid or expired.' }, 401)))
    await expect(getCurrentUser()).rejects.toThrow('Your sign-in session is invalid or expired.')
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect((dispatch.mock.calls[0][0] as Event).type).toBe(AUTH_EXPIRED_EVENT)
  })

  it('does not emit an expiry event for the initial silent session probe', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ detail: 'Sign in is required.' }, 401)))
    await expect(getCurrentUser(false)).rejects.toThrow('Sign in is required.')
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('returns refreshed expiry metadata after a password change', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ username: 'asha.dev', expires_in: 3600, expires_at: 1_900_000_000 }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await changePassword('old-password-123', 'new-password-123')
    expect(result.expires_at).toBe(1_900_000_000)
    expect(fetchMock.mock.calls[0][0]).toContain('/api/auth/change-password')
  })

  it('calls logout with credentials and tolerates network failure', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => { throw new TypeError('offline') })
    vi.stubGlobal('fetch', fetchMock)
    await expect(logout()).resolves.toBeUndefined()
    const options = fetchMock.mock.calls[0][1] as RequestInit
    expect(options.method).toBe('POST')
    expect(options.credentials).toBe('include')
  })

  it('sends chosen focus skills when generating interview questions', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({
      role: 'Python Developer (entry level)',
      difficulty: 'Beginner',
      questions: [],
    }))
    vi.stubGlobal('fetch', fetchMock)
    await generateInterviewQuestions('Python Developer (entry level)', 'Beginner', 5, ['Python', 'SQL'])
    const options = fetchMock.mock.calls[0][1] as RequestInit
    expect(fetchMock.mock.calls[0][0]).toContain('/api/interview/questions')
    expect(JSON.parse(String(options.body))).toEqual({
      role: 'Python Developer (entry level)',
      difficulty: 'Beginner',
      count: 5,
      skills: ['Python', 'SQL'],
    })
  })

  it('sends the candidate level when evaluating an interview answer', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ score: 7 }))
    vi.stubGlobal('fetch', fetchMock)
    await evaluateInterviewAnswer(
      'Python Developer',
      { question: 'Explain how Python lists work internally.', topic: 'Python', expected_points: ['Dynamic arrays'] },
      'Lists are dynamic arrays.',
      'session-id',
      'Senior',
    )
    const options = fetchMock.mock.calls[0][1] as RequestInit
    expect(fetchMock.mock.calls[0][0]).toContain('/api/interview/evaluate')
    expect(JSON.parse(String(options.body))).toEqual({
      role: 'Python Developer',
      question: 'Explain how Python lists work internally.',
      expected_points: ['Dynamic arrays'],
      answer: 'Lists are dynamic arrays.',
      level: 'Senior',
      session_id: 'session-id',
    })
  })
})
