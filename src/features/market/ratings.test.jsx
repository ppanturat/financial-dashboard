// @vitest-environment jsdom
// One metric value must get the same judgment in every card: the metric tile,
// the Metrics Summary, the Bull vs. Bear box and the tooltip scale.
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup, within } from '@testing-library/react'
import { rate, scaleFor, TONE_COLOR, RATING_DEFS } from './ratings'
import { generateMetricsSummary } from './metricsSummary'
import { MetricsGrid } from './MetricsGrid'
import { RuleBasedAssessmentCard } from './RuleBasedAssessmentCard'

const TONE_TO_BADGE = { good: 'Bull', ok: 'Neutral', watch: 'Bear', bad: 'Risk' }

// a value inside every band of the five scored metrics
const SAMPLES = {
  war_chest_ratio: [5, 2, 1.2, 0.8, 0.6, 0.3, 0.1],
  fcf: [30e9, 8e9, 2e9, 0.5e9, 0.05e9, -0.2e9, -1e9, -5e9],
  gross_margin: [0.8, 0.6, 0.4, 0.25, 0.15, 0.05, -0.1],
  forward_pe: [8, 12, 18, 25, 35, 50, 100, -3],
  revenue_yoy: [0.7, 0.3, 0.2, 0.1, 0.05, 0.01, -0.05, -0.2],
}
const TILE_LABEL = {
  war_chest_ratio: 'War Chest Ratio',
  fcf: 'Free Cash Flow',
  gross_margin: 'Gross Margin',
  forward_pe: 'Forward P/E',
  revenue_yoy: 'Revenue YoY',
}
const SWEEP_TITLE = {
  war_chest_ratio: 'Liquidity & Solvency',
  fcf: 'Capital Generation',
  gross_margin: 'Unit Economics',
  forward_pe: 'Valuation Profile',
  revenue_yoy: 'Growth Velocity',
}

const tileColor = (key, metrics) => {
  const { getByText, unmount } = render(
    <MetricsGrid metrics={metrics} isEtf={false} loading={false} />,
  )
  const card = getByText(TILE_LABEL[key]).closest('.metric-card')
  const color = ['green', 'yellow', 'red'].find((c) => card.classList.contains(c)) ?? ''
  unmount()
  return color
}

const sweepBadge = (key, metrics) => {
  const { getByText, unmount } = render(
    <RuleBasedAssessmentCard ticker="AAA" metrics={metrics} isEtf={false} loading={false} />,
  )
  const row = getByText(`${SWEEP_TITLE[key]}:`).parentElement.parentElement
  const badge = within(row).getByText(/^(Bull|Neutral|Bear|Risk)$/).textContent
  unmount()
  return badge
}

describe('every card agrees on each metric', () => {
  afterEach(cleanup)

  for (const [key, values] of Object.entries(SAMPLES)) {
    it.each(values)(`${key} = %s`, (v) => {
      const metrics = { [key]: v }
      const r = rate(key, v, metrics)
      const summaryItem = generateMetricsSummary(metrics).items.find((i) => i.key === key)
      expect(summaryItem.result.label).toBe(r.label)
      expect(summaryItem.result.color).toBe(TONE_COLOR[r.tone])
      expect(tileColor(key, metrics)).toBe(TONE_COLOR[r.tone])
      expect(sweepBadge(key, metrics)).toBe(TONE_TO_BADGE[r.tone])
    })
  }

  it('rates a loss-maker with no P/E the same in the tile and the Summary', () => {
    const metrics = { forward_pe: null, net_margin: -0.3 }
    expect(rate('forward_pe', null, metrics).label).toBe('Loss-Making')
    expect(tileColor('forward_pe', metrics)).toBe('red')
    expect(sweepBadge('forward_pe', metrics)).toBe('Risk')
  })
})

describe('the verdict and the Bull vs. Bear box never contradict', () => {
  afterEach(cleanup)

  // every combination of one sample per metric would be 25k renders; a fixed
  // pseudo-random walk over 300 of them covers the mix well
  let seed = 7
  const rnd = (n) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31
    return seed % n
  }
  const cases = Array.from({ length: 300 }, () =>
    Object.fromEntries(Object.entries(SAMPLES).map(([k, vs]) => [k, vs[rnd(vs.length)]])),
  )

  it('is never green while a metric is a major risk', () => {
    for (const m of cases) {
      const s = generateMetricsSummary(m)
      if (s.items.some((i) => i.result?.tone === 'bad')) expect(s.verdict.color).not.toBe('green')
    }
  })

  it('colours the box from the verdict', () => {
    const stanceFor = { green: 'bull', neutral: 'neutral', yellow: 'bear', red: 'bear' }
    for (const m of cases.slice(0, 60)) {
      const { getByTestId, unmount } = render(
        <RuleBasedAssessmentCard ticker="AAA" metrics={m} isEtf={false} loading={false} />,
      )
      const want = stanceFor[generateMetricsSummary(m).verdict.color]
      expect(getByTestId('probability-check').dataset.stance).toBe(want)
      unmount()
    }
  })
})

describe('tile-only ratings', () => {
  it.each([
    [0.3, 'green'],
    [1.0, ''],
    [2.0, 'yellow'],
    [3.5, 'red'],
  ])('debt/equity %s -> %s (lower is safer)', (v, color) => {
    expect(TONE_COLOR[rate('debt_to_equity', v).tone]).toBe(color)
  })

  it('leaves negative equity, P/B and institutional ownership unrated', () => {
    expect(rate('debt_to_equity', -2)).toBeNull()
    expect(rate('pb_ratio', 5)).toBeNull()
    expect(rate('institution_pct', 0.7)).toBeNull()
  })

  it.each([
    [0.8, 'red'],
    [1.2, 'yellow'],
    [2.0, 'green'],
  ])('current ratio %s -> %s', (v, color) => {
    expect(TONE_COLOR[rate('current_ratio', v).tone]).toBe(color)
  })

  it('no longer colours a barely positive margin green', () => {
    expect(rate('net_margin', 0.005).tone).toBe('watch')
    expect(rate('operating_margin', 0.03).tone).toBe('watch')
    expect(rate('roe', 0.04).tone).toBe('watch')
  })

  it('uses the forward P/E bands for trailing P/E', () => {
    for (const v of SAMPLES.forward_pe) {
      expect(rate('trailing_pe', v).label).toBe(rate('forward_pe', v).label)
    }
  })

  it('rates cash runway like the Terminal Red Flag card (1.5 and 3 years)', () => {
    expect(rate('cash_runway', 'SELF_FUNDING').tone).toBe('good')
    expect(rate('cash_runway', 1).tone).toBe('bad')
    expect(rate('cash_runway', 2).tone).toBe('watch')
    expect(rate('cash_runway', 4).tone).toBe('good')
  })
})

describe('tooltip scale', () => {
  it('has one step per band, written from the same thresholds', () => {
    for (const key of Object.keys(RATING_DEFS)) {
      const extra = ['forward_pe', 'trailing_pe', 'cash_runway'].includes(key) ? 1 : 0
      expect(scaleFor(key)).toHaveLength(RATING_DEFS[key].bands.length + extra)
    }
    expect(scaleFor('gross_margin').map((s) => s.range)).toEqual([
      '≥ 70%',
      '50% – 70%',
      '35% – 50%',
      '20% – 35%',
      '10% – 20%',
      '0% – 10%',
      '< 0%',
    ])
    expect(scaleFor('forward_pe')[0]).toEqual({ range: '< 10×', label: 'Deep Value', tone: 'good' })
  })
})
