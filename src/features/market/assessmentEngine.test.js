import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({ api: { technicals: vi.fn() } }))

import { api } from '../../lib/api'
import {
  runAdoptionCheck,
  runTerminalRedFlagSweep,
  runFundamentalSweep,
  evaluateTechnicalSignal,
  evaluateBuySignal,
  calculateAltmanZScore,
  calculatePiotroskiFScore,
  calculateBeneishMScore,
} from './assessmentEngine'

describe('runAdoptionCheck', () => {
  it('returns null without revenue growth', () => {
    expect(runAdoptionCheck({})).toBeNull()
    expect(runAdoptionCheck()).toBeNull()
  })

  it('flags low growth with R&D above gross profit', () => {
    const r = runAdoptionCheck({ revenue_yoy: 0.05, research_development: 2e9, gross_profit: 1e9 })
    expect(r).toMatchObject({
      triggered: true,
      severity: 'warning',
      title: 'High-Risk Science Project',
    })
    expect(r.text).toContain('$2.0B')
    expect(r.text).toContain('5.0%')
  })

  it('cautions on low growth alone', () => {
    expect(runAdoptionCheck({ revenue_yoy: 0.1 })).toMatchObject({
      triggered: false,
      severity: 'caution',
    })
  })

  it('flags shrinking revenue as danger', () => {
    expect(runAdoptionCheck({ revenue_yoy: -0.1 })).toMatchObject({
      triggered: true,
      severity: 'danger',
    })
  })

  it('passes at 15% growth or more', () => {
    expect(runAdoptionCheck({ revenue_yoy: 0.15 })).toMatchObject({
      triggered: false,
      severity: 'pass',
    })
  })
})

describe('runTerminalRedFlagSweep', () => {
  it('returns null without FCF or cash', () => {
    expect(runTerminalRedFlagSweep({ fcf: -1 })).toBeNull()
    expect(runTerminalRedFlagSweep({ total_cash: 1 })).toBeNull()
  })

  it('passes with positive FCF', () => {
    expect(runTerminalRedFlagSweep({ fcf: 1e9, total_cash: 0 })).toMatchObject({
      severity: 'pass',
      runway: null,
    })
  })

  it('flags runway under 1.5 years', () => {
    const r = runTerminalRedFlagSweep({ fcf: -1e9, total_cash: 1e9, total_debt: 5e8 })
    expect(r).toMatchObject({ triggered: true, severity: 'danger', runway: 1 })
    expect(r.text).toContain('12 months')
  })

  it('cautions between 1.5 and 3 years', () => {
    expect(runTerminalRedFlagSweep({ fcf: -1e9, total_cash: 2e9 })).toMatchObject({
      severity: 'caution',
      runway: 2,
    })
  })

  it('passes with 3+ years of runway', () => {
    expect(runTerminalRedFlagSweep({ fcf: -1e9, total_cash: 5e9 })).toMatchObject({
      severity: 'pass',
      runway: 5,
    })
  })
})

describe('runFundamentalSweep', () => {
  it('returns null with no metrics', () => {
    expect(runFundamentalSweep({})).toBeNull()
  })

  it('scores an all-bull profile as Strong Buy', () => {
    const r = runFundamentalSweep({
      war_chest_ratio: 2.5,
      fcf: 6e9,
      gross_margin: 0.7,
      forward_pe: 10,
      revenue_yoy: 0.3,
    })
    expect(r.score).toBe(95)
    expect(r.verdict).toBe('Strong Buy')
    expect(r.bullCount).toBe(5)
    expect(r.sweep).toHaveLength(5)
  })

  it('clamps an all-flag profile to 10 and Risk Elevated', () => {
    const r = runFundamentalSweep({
      war_chest_ratio: 0.1,
      fcf: -2e9,
      gross_margin: 0.05,
      forward_pe: 60,
      revenue_yoy: -0.1,
    })
    expect(r.score).toBe(10)
    expect(r.verdict).toBe('Risk Elevated')
    expect(r.flagCount).toBe(5)
    expect(r.probabilityText).toMatch(/^Terminal Red Flag/)
  })

  it('skips non-positive P/E', () => {
    const r = runFundamentalSweep({ forward_pe: -4 })
    expect(r.sweep).toHaveLength(0)
    expect(r.score).toBe(50)
    expect(r.verdict).toBe('Caution')
  })
})

describe('calculateAltmanZScore', () => {
  const base = {
    total_assets: 100,
    total_liabilities: 50,
    retained_earnings: 20,
    working_capital: 10,
    ebit: 10,
    market_cap: 100,
    total_revenue: 100,
  }

  it('returns null for missing or zero-denominator inputs', () => {
    expect(calculateAltmanZScore(null)).toBeNull()
    expect(calculateAltmanZScore({ ...base, ebit: null })).toBeNull()
    expect(calculateAltmanZScore({ ...base, total_assets: 0 })).toBeNull()
  })

  it('uses the 1968 coefficients on each ratio', () => {
    // A 0.1, B 0.2, C 0.1, D 2.0, E 1.0
    // 1.2*0.1 + 1.4*0.2 + 3.3*0.1 + 0.6*2.0 + 1.0*1.0 = 2.93
    const r = calculateAltmanZScore(base)
    expect(r.components).toEqual({
      workingCapitalToAssets: 0.1,
      retainedEarningsToAssets: 0.2,
      ebitToAssets: 0.1,
      marketCapToLiabilities: 2,
      salesToAssets: 1,
    })
    expect(r.score).toBe(2.93)
  })

  it('puts the zone cut-offs in the grey zone (1.81 <= Z <= 2.99)', () => {
    // market cap moves Z by 0.6 * mcap / 50: Z = 1.73 + 0.012 * mcap
    expect(calculateAltmanZScore({ ...base, market_cap: 105 }).zone).toBe('grey') // 2.99
    expect(calculateAltmanZScore({ ...base, market_cap: 105.1 }).zone).toBe('safe')
    expect(calculateAltmanZScore({ ...base, market_cap: 20 / 3 }).zone).toBe('grey') // 1.81
  })

  it.each([
    [200, 4.13, 'safe'],
    [100, 2.93, 'grey'],
    [0, 1.73, 'distress'],
  ])('market cap %s -> Z %s (%s)', (market_cap, score, zone) => {
    const r = calculateAltmanZScore({ ...base, market_cap })
    expect(r.score).toBe(score)
    expect(r.zone).toBe(zone)
  })
})

describe('calculatePiotroskiFScore', () => {
  const improving = {
    net_income: 10,
    net_income_prior: 5,
    total_assets: 100,
    total_assets_prior: 100,
    operating_cash_flow: 20,
    long_term_debt: 10,
    long_term_debt_prior: 20,
    current_assets: 50,
    current_assets_prior: 40,
    current_liabilities: 20,
    current_liabilities_prior: 20,
    shares_outstanding: 100,
    shares_outstanding_prior: 100,
    gross_margin: 0.5,
    gross_margin_prior: 0.4,
    asset_turnover: 1.2,
    asset_turnover_prior: 1.0,
  }
  const worsening = {
    ...improving,
    net_income: -10,
    net_income_prior: 5,
    operating_cash_flow: -20,
    long_term_debt: 30,
    current_assets: 30,
    shares_outstanding: 120,
    gross_margin: 0.3,
    asset_turnover: 0.8,
  }

  it('returns null for incomplete inputs', () => {
    expect(calculatePiotroskiFScore(null)).toBeNull()
    expect(calculatePiotroskiFScore({ ...improving, gross_margin: undefined })).toBeNull()
    expect(calculatePiotroskiFScore({ ...improving, current_liabilities: 0 })).toBeNull()
  })

  it('scores 9/9 when every test passes', () => {
    const r = calculatePiotroskiFScore(improving)
    expect(r.score).toBe(9)
    expect(r.tier).toBe('Strong')
    expect(r.tests).toHaveLength(9)
  })

  it('scales ROA by beginning-of-year assets when a third year is available', () => {
    // NI 10 / 9; assets 100 (end), 100 (start of year), 50 (start of prior year)
    const inputs = {
      ...improving,
      net_income: 10,
      net_income_prior: 9,
      total_assets: 100,
      total_assets_prior: 100,
      long_term_debt: 10,
      long_term_debt_prior: 9,
    }
    const test = (r, key) => r.tests.find((t) => t.key === key).pass
    // year-end assets: ROA 0.10 vs 0.09 improves; LTD/TA 0.10 vs 0.09 rises
    const yearEnd = calculatePiotroskiFScore(inputs)
    expect(test(yearEnd, 'roa_improving')).toBe(true)
    expect(test(yearEnd, 'leverage_down')).toBe(false)
    // Piotroski's definitions: ROA 10/100 = 0.10 vs 9/50 = 0.18 falls;
    // LTD / avg assets 10/100 = 0.10 vs 9/75 = 0.12 falls
    const canonical = calculatePiotroskiFScore({ ...inputs, total_assets_prior2: 50 })
    expect(test(canonical, 'roa_improving')).toBe(false)
    expect(test(canonical, 'leverage_down')).toBe(true)
  })

  it('passes the leverage test for a company with no long-term debt', () => {
    const r = calculatePiotroskiFScore({ ...improving, long_term_debt: 0, long_term_debt_prior: 0 })
    expect(r.tests.find((t) => t.key === 'leverage_down').pass).toBe(true)
  })

  it('scores low when fundamentals deteriorate', () => {
    const r = calculatePiotroskiFScore(worsening)
    // every test fails, including OCF > net income (-20 > -10 is false)
    expect(r.score).toBe(0)
    expect(r.tier).toBe('Weak')
  })
})

describe('calculateBeneishMScore', () => {
  // identical current and prior periods make every index 1, so
  // M = -2.48 + 4.679 * TATA
  const steady = {
    net_receivables: 10,
    net_receivables_prior: 10,
    sales: 100,
    sales_prior: 100,
    cogs: 60,
    cogs_prior: 60,
    current_assets: 30,
    current_assets_prior: 30,
    ppe: 20,
    ppe_prior: 20,
    depreciation: 5,
    depreciation_prior: 5,
    sga_expense: 10,
    sga_expense_prior: 10,
    total_assets: 100,
    total_assets_prior: 100,
    current_liabilities: 20,
    current_liabilities_prior: 20,
    long_term_debt: 10,
    long_term_debt_prior: 10,
    net_income: 10,
    cash_flow_from_ops: 10,
  }

  it('returns null for incomplete inputs', () => {
    expect(calculateBeneishMScore(null)).toBeNull()
    expect(calculateBeneishMScore({ ...steady, sales: 0 })).toBeNull()
    expect(calculateBeneishMScore({ ...steady, cogs: null })).toBeNull()
  })

  it('does not flag a steady company with no accruals', () => {
    const r = calculateBeneishMScore(steady)
    expect(r.score).toBe(-2.48)
    expect(r.flagged).toBe(false)
    expect(r.components.tata).toBe(0)
  })

  it('matches a hand-computed M-score with every index moving', () => {
    const r = calculateBeneishMScore({
      net_receivables: 12,
      net_receivables_prior: 10,
      sales: 120,
      sales_prior: 100,
      cogs: 80,
      cogs_prior: 60,
      current_assets: 40,
      current_assets_prior: 30,
      ppe: 25,
      ppe_prior: 20,
      depreciation: 6,
      depreciation_prior: 5,
      sga_expense: 15,
      sga_expense_prior: 10,
      total_assets: 130,
      total_assets_prior: 100,
      current_liabilities: 30,
      current_liabilities_prior: 20,
      long_term_debt: 20,
      long_term_debt_prior: 10,
      net_income: 12,
      cash_flow_from_ops: 8,
    })
    const c = r.components
    expect(c.dsri).toBeCloseTo(1.0, 6) // (12/120) / (10/100)
    expect(c.gmi).toBeCloseTo(1.2, 6) // 0.40 / 0.3333
    expect(c.aqi).toBeCloseTo(1.0, 6) // (1 - 65/130) / (1 - 50/100)
    expect(c.sgi).toBeCloseTo(1.2, 6) // 120 / 100
    expect(c.depi).toBeCloseTo(1.033333, 5) // (5/25) / (6/31)
    expect(c.sgai).toBeCloseTo(1.25, 6) // (15/120) / (10/100)
    expect(c.tata).toBeCloseTo(0.030769, 5) // (12 - 8) / 130
    expect(c.lvgi).toBeCloseTo(1.282051, 5) // ((30+20)/130) / ((20+10)/100)
    // -4.84 + 0.92 + 0.6336 + 0.404 + 1.0704 + 0.11883 - 0.215 + 0.14397 - 0.41923
    expect(r.score).toBe(-2.18)
    expect(r.flagged).toBe(false)
  })

  it('flags large positive accruals', () => {
    const r = calculateBeneishMScore({ ...steady, net_income: 30, cash_flow_from_ops: 10 })
    expect(r.score).toBe(-1.54)
    expect(r.flagged).toBe(true)
  })
})

describe('evaluateTechnicalSignal', () => {
  beforeEach(() => {
    api.technicals.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('returns the empty result when history is too short', async () => {
    api.technicals.mockResolvedValue({ closes: [1, 2, 3], volumes: [1, 2, 3] })
    const r = await evaluateTechnicalSignal('AAA')
    expect(r.available).toBe(false)
    expect(r.signal).toBe(false)
    expect(r.rsi).toBeNull()
  })

  it('skips days with a missing close instead of counting them as 0', async () => {
    const closes = Array.from({ length: 60 }, (_, i) => 100 + i)
    closes[30] = null
    const volumes = Array(60).fill(1000)
    const dates = closes.map((_, i) => `2026-10-${String((i % 28) + 1).padStart(2, '0')}`)
    api.technicals.mockResolvedValue({ closes, volumes, dates })

    const r = await evaluateTechnicalSignal('AAA')
    expect(r.available).toBe(true)
    // the 50 real closes before the last are 110..159 minus the dropped 130
    const kept = closes.filter((c) => c != null).slice(-50)
    expect(r.sma50).toBeCloseTo(kept.reduce((a, b) => a + b, 0) / 50)
    expect(r.asOf).toBe(dates[59])
  })

  it('returns the empty result when the API fails', async () => {
    api.technicals.mockRejectedValue(new Error('boom'))
    const r = await evaluateTechnicalSignal('AAA')
    expect(r.available).toBe(false)
    expect(r.signal).toBe(false)
    expect(r.currentPrice).toBeNull()
  })

  it('detects an RSI cross above 30 with price over SMA-50 and a volume spike', async () => {
    // 59 days of steady decline drive RSI to 0, then one large up day
    const closes = Array.from({ length: 59 }, (_, i) => 200 - i)
    closes.push(300)
    const volumes = Array(59).fill(1000).concat(2000)
    api.technicals.mockResolvedValue({ closes, volumes })

    const r = await evaluateTechnicalSignal('AAA')
    expect(r.rsiCrossedUp).toBe(true)
    expect(r.aboveSMA50).toBe(true)
    expect(r.volumeSpike).toBe(true)
    expect(r.signal).toBe(true)
    expect(await evaluateBuySignal('AAA')).toBe(true)
  })

  it('does not signal in a steady uptrend (RSI never below 30)', async () => {
    const closes = Array.from({ length: 60 }, (_, i) => 100 + i)
    const volumes = Array(60).fill(1000)
    api.technicals.mockResolvedValue({ closes, volumes })

    const r = await evaluateTechnicalSignal('AAA')
    expect(r.rsi).toBe(100)
    expect(r.rsiCrossedUp).toBe(false)
    expect(r.aboveSMA50).toBe(true)
    expect(r.volumeSpike).toBe(false)
    expect(r.signal).toBe(false)
  })
})
