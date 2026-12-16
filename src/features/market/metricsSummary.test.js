import { describe, it, expect } from 'vitest'
import { generateMetricsSummary } from './metricsSummary'

const strong = {
  war_chest_ratio: 3,
  fcf: 25e9,
  gross_margin: 0.75,
  forward_pe: 12,
  revenue_yoy: 0.3,
}

describe('generateMetricsSummary', () => {
  it('returns null without metrics', () => {
    expect(generateMetricsSummary(null)).toBeNull()
    expect(generateMetricsSummary(undefined)).toBeNull()
  })

  it('scores a strong profile with the weighted average', () => {
    const r = generateMetricsSummary(strong)
    // 95*.15 + 98*.25 + 95*.25 + 80*.15 + 88*.20 = 92.1
    expect(r.score).toBe(92)
    expect(r.verdict.label).toBe('Strong Buy Signal')
    expect(r.verdict.color).toBe('green')
    expect(r.items.map((i) => i.key)).toEqual([
      'war_chest_ratio',
      'fcf',
      'gross_margin',
      'forward_pe',
      'revenue_yoy',
    ])
    expect(r.items.map((i) => i.result.label)).toEqual([
      'Exceptional',
      'Exceptional',
      'World-Class',
      'Cheap',
      'Very High',
    ])
  })

  it('reports insufficient data when every metric is missing', () => {
    const r = generateMetricsSummary({})
    expect(r.score).toBe(0)
    expect(r.verdict.label).toBe('Insufficient Data')
    expect(r.items.every((i) => i.result === null)).toBe(true)
  })

  it('renormalises weights over the metrics that are present', () => {
    const r = generateMetricsSummary({ fcf: -3e9 })
    expect(r.score).toBe(5)
    expect(r.items[1].result.label).toBe('Severe Burn')
    expect(r.verdict.label).toBe('Below Average')
  })

  it('flags three critical red metrics as High Risk', () => {
    const r = generateMetricsSummary({
      war_chest_ratio: 0.1,
      fcf: -3e9,
      gross_margin: -0.05,
      forward_pe: 18,
      revenue_yoy: 0.5,
    })
    expect(r.verdict.label).toBe('High Risk')
    expect(r.verdict.color).toBe('red')
  })

  it.each([
    [3, 'Exceptional'],
    [1.5, 'Strong'],
    [1, 'Healthy'],
    [0.7, 'Adequate'],
    [0.5, 'Thin'],
    [0.2, 'Stressed'],
    [0.1, 'Critical'],
  ])('balance sheet ratio %s -> %s', (v, label) => {
    expect(generateMetricsSummary({ war_chest_ratio: v }).items[0].result.label).toBe(label)
  })

  it.each([
    [-5, 'Loss-Making'],
    [0, 'Loss-Making'],
    [9.9, 'Deep Value'],
    [14, 'Cheap'],
    [19, 'Fair'],
    [29, 'Moderate'],
    [39, 'Premium'],
    [59, 'Expensive'],
    [60, 'Extreme'],
  ])('forward P/E %s -> %s', (v, label) => {
    expect(generateMetricsSummary({ forward_pe: v }).items[3].result.label).toBe(label)
  })
})

describe('loss-making companies', () => {
  const base = { war_chest_ratio: 2, fcf: 2e9, gross_margin: 0.55, revenue_yoy: 0.2 }

  it('scores valuation as Loss-Making when there is no P/E and the net margin is negative', () => {
    const s = generateMetricsSummary({ ...base, forward_pe: null, net_margin: -0.1 })
    const valuation = s.items.find((i) => i.key === 'forward_pe').result
    expect(valuation.label).toBe('Loss-Making')
    // weights .15/.25/.25/.15/.20 on 80/75/82/20/75 -> 69.25 -> 69
    expect(s.score).toBe(69)
  })

  it('leaves a profitable company without a forward P/E unscored on valuation', () => {
    const s = generateMetricsSummary({ ...base, forward_pe: null, net_margin: 0.1 })
    expect(s.items.find((i) => i.key === 'forward_pe').result).toBeNull()
    // (80*.15 + 75*.25 + 82*.25 + 75*.20) / .85 = 66.25 / .85 = 77.94 -> 78
    expect(s.score).toBe(78)
  })
})

describe('verdict narrative', () => {
  it('reads as two plain sentences', () => {
    const { text } = generateMetricsSummary({
      war_chest_ratio: 15,
      fcf: 2e9,
      gross_margin: 0.8,
      forward_pe: 180,
      revenue_yoy: 0.48,
    }).verdict
    expect(text).toMatch(
      /^A gross margin of 80\.0% shows strong pricing power, cash generation is strong and the balance sheet carries manageable debt\. Revenue is growing at a healthy pace, but the valuation demands flawless execution\. /,
    )
    expect(text).not.toMatch(/, [A-Z]|\. [a-z]/)
  })
})
