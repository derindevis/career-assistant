import { describe, expect, it } from 'vitest'
import { NAV_LINKS, normalizePathname, routeForPathname } from './router'

describe('router', () => {
  it('exposes one navigation entry with a unique path per page', () => {
    expect(new Set(NAV_LINKS.map((link) => link.id)).size).toBe(NAV_LINKS.length)
    expect(new Set(NAV_LINKS.map((link) => link.path)).size).toBe(NAV_LINKS.length)
    expect(NAV_LINKS.find((link) => link.id === 'history')?.path).toBe('/history')
  })

  it('normalizes trailing slashes and falls back to overview for unknown paths', () => {
    expect(normalizePathname('/')).toBe('/')
    expect(normalizePathname('/history')).toBe('/history')
    expect(normalizePathname('/history/')).toBe('/history')
    expect(normalizePathname('/not-a-page')).toBe('/')
  })

  it('resolves a route link for each known path', () => {
    expect(routeForPathname('/resume').id).toBe('resume')
    expect(routeForPathname('/job-match').id).toBe('job-match')
    expect(routeForPathname('/account').id).toBe('account')
    expect(routeForPathname('/missing').id).toBe('overview')
  })
})
