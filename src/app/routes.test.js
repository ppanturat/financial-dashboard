import { describe, it, expect } from 'vitest'
import { matchesProfile, parseRoute, profilePath, stockPath, tabPath } from './routes'

describe('parseRoute', () => {
  it.each([
    ['/', { tab: 'market', ticker: null, profile: null, known: true }],
    ['', { tab: 'market', ticker: null, profile: null, known: true }],
    ['/stock/NVDA', { tab: 'market', ticker: 'NVDA', profile: null, known: true }],
    ['/stock/brk-b/', { tab: 'market', ticker: 'BRK-B', profile: null, known: true }],
    ['/stock/%5EGSPC', { tab: 'market', ticker: '^GSPC', profile: null, known: true }],
    ['/portfolio', { tab: 'portfolio', ticker: null, profile: null, known: true }],
    ['/network', { tab: 'social', ticker: null, profile: null, known: true }],
    ['/news/', { tab: 'intelligence', ticker: null, profile: null, known: true }],
    ['/nope', { tab: 'market', ticker: null, profile: null, known: false }],
    ['/stock/A/B', { tab: 'market', ticker: null, profile: null, known: false }],
    ['/u/friend', { tab: 'social', ticker: null, profile: 'friend', known: true }],
    ['/u/Friend/', { tab: 'social', ticker: null, profile: 'Friend', known: true }],
    ['/u/', { tab: 'market', ticker: null, profile: null, known: false }],
    ['/u/a/b', { tab: 'market', ticker: null, profile: null, known: false }],
  ])('%s', (path, expected) => {
    expect(parseRoute(path)).toEqual(expected)
  })
})

describe('paths', () => {
  it('builds stock and tab paths', () => {
    expect(stockPath('NVDA')).toBe('/stock/NVDA')
    expect(stockPath('^GSPC')).toBe('/stock/%5EGSPC')
    expect(stockPath('')).toBe('/')
    expect(tabPath('market', 'AAPL')).toBe('/stock/AAPL')
    expect(tabPath('market')).toBe('/')
    expect(tabPath('portfolio', 'AAPL')).toBe('/portfolio')
    expect(tabPath('social')).toBe('/network')
    expect(tabPath('intelligence')).toBe('/news')
  })
})

describe('profile links', () => {
  it('uses the username, or the id when there is none', () => {
    expect(profilePath({ id: 'u2', username: 'friend' })).toBe('/u/friend')
    expect(profilePath({ id: 'u2', username: '' })).toBe('/u/u2')
    expect(profilePath({ id: 'u2', username: null })).toBe('/u/u2')
  })

  it('matches a username ignoring case, or an exact id', () => {
    expect(matchesProfile({ id: 'u2', username: 'friend' }, 'Friend')).toBe(true)
    expect(matchesProfile({ id: 'u2', username: 'friend' }, 'u2')).toBe(true)
    expect(matchesProfile({ id: 'u2', username: 'friend' }, 'other')).toBe(false)
    expect(matchesProfile({ id: 'u2', username: '' }, '')).toBe(false)
  })
})
