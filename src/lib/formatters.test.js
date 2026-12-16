import { describe, it, expect } from 'vitest'
import { fmt, formatXAxis } from './formatters'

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
