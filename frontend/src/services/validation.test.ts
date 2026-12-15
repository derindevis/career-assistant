import { describe, expect, it } from 'vitest'
import { parseSkillGaps, validateCredentials } from './validation'

describe('validateCredentials', () => {
  it('accepts a valid username and password', () => {
    expect(validateCredentials(' asha.dev ', 'a-long-enough-password')).toBeNull()
  })

  it('rejects usernames that are too short or contain disallowed characters', () => {
    expect(validateCredentials('ab', 'a-long-enough-password')).toMatch(/3–48/)
    expect(validateCredentials('asha dev', 'a-long-enough-password')).toMatch(/may only contain/)
  })

  it('rejects short, long, and username-matching passwords', () => {
    expect(validateCredentials('asha.dev', 'short')).toMatch(/at least 8/)
    expect(validateCredentials('asha.dev', 'x'.repeat(129))).toMatch(/128/)
    expect(validateCredentials('asha.dev', 'Asha.Dev')).toMatch(/must not match your username/)
  })
})

describe('parseSkillGaps', () => {
  it('trims, removes blanks, and de-duplicates case-insensitively', () => {
    expect(parseSkillGaps(' SQL, testing , sql ,, Testing ')).toEqual(['SQL', 'testing'])
  })

  it('caps the list at twenty gaps', () => {
    const text = Array.from({ length: 25 }, (_, index) => `Skill ${index}`).join(', ')
    expect(parseSkillGaps(text)).toHaveLength(20)
  })
})
