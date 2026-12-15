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
