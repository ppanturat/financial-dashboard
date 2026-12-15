import { describe, it, expect } from 'vitest'
import { parseRoute, stockPath, tabPath } from './routes'

describe('parseRoute', () => {
  it.each([
    ['/', { tab: 'market', ticker: null, known: true }],
    ['', { tab: 'market', ticker: null, known: true }],
    ['/stock/NVDA', { tab: 'market', ticker: 'NVDA', known: true }],
    ['/stock/brk-b/', { tab: 'market', ticker: 'BRK-B', known: true }],
    ['/stock/%5EGSPC', { tab: 'market', ticker: '^GSPC', known: true }],
    ['/portfolio', { tab: 'portfolio', ticker: null, known: true }],
    ['/network', { tab: 'social', ticker: null, known: true }],
    ['/news/', { tab: 'intelligence', ticker: null, known: true }],
    ['/nope', { tab: 'market', ticker: null, known: false }],
    ['/stock/A/B', { tab: 'market', ticker: null, known: false }],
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
