import { describe, it, expect } from 'vitest'
import { getMetricColor, fmt, formatXAxis } from './formatters'

// tile colours must agree with the scale text in src/lib/constants.js
describe('getMetricColor', () => {
  it.each([
    [0.3, 'green'],
    [1.0, ''],
    [2.0, 'yellow'],
    [3.5, 'red'],
  ])('debt/equity %s -> %s (lower is safer)', (v, color) => {
    expect(getMetricColor(v, 'leverage')).toBe(color)
  })

  it.each([
    [0.8, 'red'],
    [1.2, 'yellow'],
    [2.0, 'green'],
  ])('current ratio %s -> %s', (v, color) => {
    expect(getMetricColor(v, 'currentRatio')).toBe(color)
  })

  it('colours P/S, short ratio and insider ownership by their own scales', () => {
    expect(getMetricColor(1.5, 'ps')).toBe('green')
    expect(getMetricColor(25, 'ps')).toBe('red')
    expect(getMetricColor(5, 'shortRatio')).toBe('')
    expect(getMetricColor(12, 'shortRatio')).toBe('red')
    expect(getMetricColor(0.02, 'insider')).toBe('')
    expect(getMetricColor(0.1, 'insider')).toBe('green')
    expect(getMetricColor(5, 'none')).toBe('')
  })
})

describe('fmt', () => {
  it('shows debt/equity as a plain ratio', () => {
    expect(fmt(1.5, 'raw')).toBe('1.50')
  })
})

describe('formatXAxis', () => {
  const ts = '2024-03-15T12:00:00'

  it('shows only the year for the all-time chart', () => {
    expect(formatXAxis(ts, 'ALL')).toBe('2024')
  })

  it('shows month and year for 1Y and month/day for shorter ranges', () => {
    expect(formatXAxis(ts, '1Y')).toBe('Mar 24')
    expect(formatXAxis(ts, '1M')).toBe('3/15')
  })
})
