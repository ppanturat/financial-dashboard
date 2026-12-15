import { describe, it, expect } from 'vitest'
import { applyTrade, buildPortfolioSeries, labelFor } from './portfolioHistory'

const day = (d) => `2026-12-${String(d).padStart(2, '0')}T00:00:00-05:00`

describe('buildPortfolioSeries', () => {
  it('sums shares x close for each day', () => {
    const series = buildPortfolioSeries(
      [
        { ticker: 'AAA', amount: 2, fallbackPrice: 0 },
        { ticker: 'BBB', amount: 10, fallbackPrice: 0 },
      ],
      {
        AAA: [
          { t: day(1), c: 100 },
          { t: day(2), c: 110 },
        ],
        BBB: [
          { t: day(1), c: 5 },
          { t: day(2), c: 4 },
        ],
      },
      '1M',
    )
    // day 1: 2*100 + 10*5 = 250; day 2: 2*110 + 10*4 = 260
    expect(series.map((p) => p.value)).toEqual([250, 260])
    expect(series.map((p) => p.label)).toEqual(['12/1', '12/2'])
  })

  it('carries a missing close forward and starts once every ticker has data', () => {
    const series = buildPortfolioSeries(
      [
        { ticker: 'AAA', amount: 1, fallbackPrice: 0 },
        { ticker: 'BBB', amount: 1, fallbackPrice: 0 },
      ],
      {
        AAA: [
          { t: day(1), c: 10 },
          { t: day(2), c: 11 },
          { t: day(3), c: 12 },
          { t: day(4), c: 13 },
        ],
        // listed later, and no close on day 3 (holiday on its exchange)
        BBB: [
          { t: day(2), c: 50 },
          { t: day(4), c: 60 },
        ],
      },
      '1M',
    )
    // day 1 is dropped (BBB has no price yet); day 3 reuses BBB's day-2 close
    expect(series.map((p) => p.value)).toEqual([61, 62, 73])
  })

  it('prices a ticker without history at its fallback price', () => {
    const series = buildPortfolioSeries(
      [
        { ticker: 'AAA', amount: 1, fallbackPrice: 0 },
        { ticker: 'ZZZ', amount: 3, fallbackPrice: 20 },
      ],
      { AAA: [{ t: day(1), c: 10 }] },
      '1M',
    )
    expect(series.map((p) => p.value)).toEqual([70])
  })

  it('skips zero-share holdings and returns nothing without history', () => {
    const holdings = [{ ticker: 'AAA', amount: 0, fallbackPrice: 5 }]
    expect(buildPortfolioSeries(holdings, { AAA: [{ t: day(1), c: 1 }] }, '1M')).toEqual([])
    expect(
      buildPortfolioSeries([{ ticker: 'AAA', amount: 1, fallbackPrice: 5 }], undefined, '1M'),
    ).toEqual([])
  })
})

describe('labelFor', () => {
  it('labels in the market clock, not the viewer time zone', () => {
    const t = '2026-12-14T09:30:00-05:00'
    expect(labelFor(t, '1D')).toBe('09:30')
    expect(labelFor(t, '1W')).toBe('12/14 09:30')
    expect(labelFor(t, '3M')).toBe('12/14')
    expect(labelFor(t, '1Y')).toBe("Dec '26")
  })
})

describe('applyTrade', () => {
  it('blends a buy into the average cost', () => {
    // 10 @ 100 + 10 @ 120 -> 20 @ 110
    expect(applyTrade(10, 100, 'buy', 10, 120)).toEqual({ shares: 20, avgCost: 110, realized: 0 })
  })

  it('keeps the average cost on a sale and realizes the difference', () => {
    // sell 4 of 20 @ 150 with cost 110: (150 - 110) * 4 = 160
    expect(applyTrade(20, 110, 'sell', 4, 150)).toEqual({ shares: 16, avgCost: 110, realized: 160 })
    // selling below cost is a realized loss
    expect(applyTrade(20, 110, 'sell', 5, 100).realized).toBe(-50)
  })
})
