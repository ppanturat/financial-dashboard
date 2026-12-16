/**
 * The one place that decides whether a metric is good or bad.
 *
 * The metric tiles, the Metrics Summary (and its 0–100 score), the Bull vs.
 * Bear box and the tile tooltips' scale text all read these bands, so a value
 * can no longer be green in one card and red in another.
 */
import type { Metrics } from '../../types/api'

/** good = strength, ok = neutral, watch = weak spot, bad = major risk */
export type Tone = 'good' | 'ok' | 'watch' | 'bad'

export interface Rating {
  label: string
  tone: Tone
  /** 0–100 points; only the five scored metrics use it */
  score: number
  note: string
}

interface Band {
  /** 'up' metrics: value >= at. 'down' metrics: value < at. Omit on the last band. */
  at?: number
  label: string
  tone: Tone
  score?: number
  note?: (v: number) => string
}

interface RatingDef {
  /** 'up' = higher is better, 'down' = lower is better */
  direction: 'up' | 'down'
  /** how a threshold is written in the scale text */
  unit: 'ratio' | 'x' | 'pct' | 'usdB' | 'years'
  bands: Band[]
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`
const usdB = (v: number) => (v / 1e9).toFixed(1)

const PE_DEF: RatingDef = {
  direction: 'down',
  unit: 'x',
  bands: [
    {
      at: 10,
      label: 'Deep Value',
      tone: 'good',
      score: 88,
      note: (v) =>
        `P/E of ${v.toFixed(1)}× — priced at a significant discount to historical norms.`,
    },
    {
      at: 15,
      label: 'Cheap',
      tone: 'good',
      score: 80,
      note: (v) => `P/E of ${v.toFixed(1)}× — below market average. Potential value opportunity.`,
    },
    {
      at: 20,
      label: 'Fair',
      tone: 'ok',
      score: 68,
      note: (v) => `P/E of ${v.toFixed(1)}× — in line with broad market average.`,
    },
    {
      at: 30,
      label: 'Moderate',
      tone: 'ok',
      score: 55,
      note: (v) =>
        `P/E of ${v.toFixed(1)}× — modest premium. Requires consistent earnings delivery.`,
    },
    {
      at: 40,
      label: 'Premium',
      tone: 'watch',
      score: 40,
      note: (v) =>
        `P/E of ${v.toFixed(1)}× — richly valued. Market expects strong growth execution.`,
    },
    {
      at: 60,
      label: 'Expensive',
      tone: 'bad',
      score: 25,
      note: (v) =>
        `P/E of ${v.toFixed(1)}× — expensive. Any miss in expectations could cause significant drawdown.`,
    },
    {
      label: 'Extreme',
      tone: 'bad',
      score: 10,
      note: (v) =>
        `P/E of ${v.toFixed(1)}× — priced for perfection. High risk of multiple compression.`,
    },
  ],
}

export const RATING_DEFS = {
  war_chest_ratio: {
    direction: 'up',
    unit: 'ratio',
    bands: [
      {
        at: 3,
        label: 'Exceptional',
        tone: 'good',
        score: 95,
        note: () => 'Cash reserves dwarf total debt — near-zero financial distress risk.',
      },
      {
        at: 1.5,
        label: 'Strong',
        tone: 'good',
        score: 80,
        note: () => 'Cash comfortably exceeds debt obligations.',
      },
      {
        at: 1,
        label: 'Healthy',
        tone: 'good',
        score: 65,
        note: () => 'Cash covers debt. Balance sheet is in good shape.',
      },
      {
        at: 0.7,
        label: 'Adequate',
        tone: 'ok',
        score: 50,
        note: () => 'Cash slightly below debt — manageable but worth watching.',
      },
      {
        at: 0.5,
        label: 'Thin',
        tone: 'watch',
        score: 35,
        note: () =>
          'Limited cash buffer relative to debt load. Tightening conditions could pressure liquidity.',
      },
      {
        at: 0.2,
        label: 'Stressed',
        tone: 'bad',
        score: 20,
        note: () => 'Cash covers less than half of debt. Refinancing risk is elevated.',
      },
      {
        label: 'Critical',
        tone: 'bad',
        score: 8,
        note: () =>
          'Dangerously low cash-to-debt. High risk of financial distress or dilutive capital raise.',
      },
    ],
  },
  fcf: {
    direction: 'up',
    unit: 'usdB',
    bands: [
      {
        at: 20e9,
        label: 'Exceptional',
        tone: 'good',
        score: 98,
        note: (v) => `FCF of $${usdB(v)}B — massive capital generation machine.`,
      },
      {
        at: 5e9,
        label: 'Very Strong',
        tone: 'good',
        score: 88,
        note: (v) => `FCF of $${usdB(v)}B — company self-funds growth with ease.`,
      },
      {
        at: 1e9,
        label: 'Strong',
        tone: 'good',
        score: 75,
        note: (v) =>
          `FCF of $${usdB(v)}B — healthy cash generation supporting operations and returns.`,
      },
      {
        at: 0.1e9,
        label: 'Positive',
        tone: 'good',
        score: 60,
        note: () => 'Positive FCF — operations generating more cash than they consume.',
      },
      {
        at: 0,
        label: 'Breakeven',
        tone: 'ok',
        score: 45,
        note: () => 'Near-zero FCF — barely covering operational cash needs.',
      },
      {
        at: -0.5e9,
        label: 'Burning',
        tone: 'watch',
        score: 30,
        note: (v) =>
          `Negative FCF of $${Math.abs(v / 1e9).toFixed(2)}B — burning cash. Sustainable only with strong growth or reserves.`,
      },
      {
        at: -2e9,
        label: 'High Burn',
        tone: 'bad',
        score: 15,
        note: (v) =>
          `Significant cash burn of $${usdB(Math.abs(v))}B — survival depends on continued funding.`,
      },
      {
        label: 'Severe Burn',
        tone: 'bad',
        score: 5,
        note: (v) =>
          `Extreme cash burn of $${usdB(Math.abs(v))}B — existential risk without immediate capital.`,
      },
    ],
  },
  gross_margin: {
    direction: 'up',
    unit: 'pct',
    bands: [
      {
        at: 0.7,
        label: 'World-Class',
        tone: 'good',
        score: 95,
        note: (v) => `${pct(v)} gross margin — software/luxury-tier pricing power.`,
      },
      {
        at: 0.5,
        label: 'Excellent',
        tone: 'good',
        score: 82,
        note: (v) => `${pct(v)} gross margin — strong pricing power and low unit costs.`,
      },
      {
        at: 0.35,
        label: 'Good',
        tone: 'good',
        score: 65,
        note: (v) => `${pct(v)} gross margin — solid for most sectors.`,
      },
      {
        at: 0.2,
        label: 'Average',
        tone: 'ok',
        score: 48,
        note: (v) => `${pct(v)} gross margin — typical for manufacturing or retail.`,
      },
      {
        at: 0.1,
        label: 'Thin',
        tone: 'watch',
        score: 30,
        note: (v) => `${pct(v)} gross margin — minimal pricing power. Cost discipline is critical.`,
      },
      {
        at: 0,
        label: 'Razor-Thin',
        tone: 'bad',
        score: 15,
        note: (v) => `${pct(v)} gross margin — nearly no room for error on costs.`,
      },
      {
        label: 'Negative',
        tone: 'bad',
        score: 5,
        note: () =>
          'Negative gross margin — selling below cost. Unsustainable without rapid improvement.',
      },
    ],
  },
  forward_pe: PE_DEF,
  revenue_yoy: {
    direction: 'up',
    unit: 'pct',
    bands: [
      {
        at: 0.5,
        label: 'Hypergrowth',
        tone: 'good',
        score: 98,
        note: (v) =>
          `${pct(v)} YoY growth — hypergrowth stage. Execution and margin trajectory are key.`,
      },
      {
        at: 0.25,
        label: 'Very High',
        tone: 'good',
        score: 88,
        note: (v) => `${pct(v)} YoY growth — well above market rate. Strong demand signal.`,
      },
      {
        at: 0.15,
        label: 'High',
        tone: 'good',
        score: 75,
        note: (v) => `${pct(v)} YoY growth — outpacing most peers.`,
      },
      {
        at: 0.08,
        label: 'Healthy',
        tone: 'good',
        score: 60,
        note: (v) => `${pct(v)} YoY growth — solid, above-inflation growth.`,
      },
      {
        at: 0.03,
        label: 'Modest',
        tone: 'ok',
        score: 48,
        note: (v) => `${pct(v)} YoY growth — steady but low. Watch for deceleration.`,
      },
      {
        at: 0,
        label: 'Flat',
        tone: 'watch',
        score: 35,
        note: (v) =>
          `${pct(v)} YoY growth — near stagnation. Pricing power or market share may be eroding.`,
      },
      {
        at: -0.1,
        label: 'Declining',
        tone: 'bad',
        score: 20,
        note: (v) =>
          `${pct(v)} YoY — revenue contracting. Structural or cyclical headwind present.`,
      },
      {
        label: 'Collapsing',
        tone: 'bad',
        score: 8,
        note: (v) =>
          `${pct(v)} YoY — severe revenue contraction. Business model under serious threat.`,
      },
    ],
  },
  // tile-only metrics: not part of the 0–100 score
  operating_margin: {
    direction: 'up',
    unit: 'pct',
    bands: [
      { at: 0.25, label: 'Exceptional', tone: 'good' },
      { at: 0.1, label: 'Healthy', tone: 'good' },
      { at: 0, label: 'Thin', tone: 'watch' },
      { label: 'Operating Loss', tone: 'bad' },
    ],
  },
  net_margin: {
    direction: 'up',
    unit: 'pct',
    bands: [
      { at: 0.15, label: 'Strong', tone: 'good' },
      { at: 0.05, label: 'Solid', tone: 'good' },
      { at: 0, label: 'Thin', tone: 'watch' },
      { label: 'Unprofitable', tone: 'bad' },
    ],
  },
  earnings_yoy: {
    direction: 'up',
    unit: 'pct',
    bands: [
      { at: 0.25, label: 'Accelerating', tone: 'good' },
      { at: 0.1, label: 'Healthy', tone: 'good' },
      { at: 0, label: 'Slow', tone: 'ok' },
      { at: -0.1, label: 'Shrinking', tone: 'watch' },
      { label: 'Falling Fast', tone: 'bad' },
    ],
  },
  roe: {
    direction: 'up',
    unit: 'pct',
    bands: [
      { at: 0.2, label: 'Exceptional', tone: 'good' },
      { at: 0.1, label: 'Solid', tone: 'good' },
      { at: 0, label: 'Weak', tone: 'watch' },
      { label: 'Destroying Value', tone: 'bad' },
    ],
  },
  roa: {
    direction: 'up',
    unit: 'pct',
    bands: [
      { at: 0.1, label: 'Asset-Efficient', tone: 'good' },
      { at: 0.05, label: 'Good', tone: 'good' },
      { at: 0, label: 'Low', tone: 'watch' },
      { label: 'Losing Money', tone: 'bad' },
    ],
  },
  // same bands as forward P/E so the two P/E tiles never disagree
  trailing_pe: PE_DEF,
  ps_ratio: {
    direction: 'down',
    unit: 'x',
    bands: [
      { at: 2, label: 'Cheap Revenue', tone: 'good' },
      { at: 8, label: 'Normal for Tech', tone: 'ok' },
      { at: 20, label: 'High Growth Premium', tone: 'watch' },
      { label: 'Speculative', tone: 'bad' },
    ],
  },
  debt_to_equity: {
    direction: 'down',
    unit: 'ratio',
    bands: [
      { at: 0.5, label: 'Conservative', tone: 'good' },
      { at: 1.5, label: 'Normal', tone: 'ok' },
      { at: 3, label: 'Elevated', tone: 'watch' },
      { label: 'High Leverage', tone: 'bad' },
    ],
  },
  current_ratio: {
    direction: 'up',
    unit: 'ratio',
    bands: [
      { at: 1.5, label: 'Healthy', tone: 'good' },
      { at: 1, label: 'Tight', tone: 'watch' },
      { label: 'Short-Term Stress', tone: 'bad' },
    ],
  },
  cash_runway: {
    direction: 'up',
    unit: 'years',
    bands: [
      { at: 3, label: 'Healthy', tone: 'good' },
      { at: 1.5, label: 'Caution', tone: 'watch' },
      { label: 'Danger', tone: 'bad' },
    ],
  },
  short_ratio: {
    direction: 'down',
    unit: 'ratio',
    bands: [
      { at: 5, label: 'Low to Moderate', tone: 'ok' },
      { at: 10, label: 'High (contrarian signal)', tone: 'ok' },
      { label: 'Extreme Short Interest', tone: 'bad' },
    ],
  },
  insider_pct: {
    direction: 'up',
    unit: 'pct',
    bands: [
      { at: 0.05, label: 'High Conviction', tone: 'good' },
      { label: 'Low Alignment', tone: 'ok' },
    ],
  },
} satisfies Record<string, RatingDef>

export type RatedKey = keyof typeof RATING_DEFS

const LOSS_MAKING: Rating = {
  label: 'Loss-Making',
  tone: 'bad',
  score: 20,
  note: 'Negative earnings — no meaningful P/E. Profitability is the core challenge.',
}

/**
 * Yahoo leaves out a negative P/E, so a company losing money would otherwise
 * just have no valuation score and be averaged over its other four metrics.
 * With no forward P/E and a negative net margin, treat it as loss-making.
 */
export function isLossMaking(metrics: Partial<Metrics> | null | undefined): boolean {
  if (!metrics) return false
  const nm = metrics.net_margin
  return metrics.forward_pe == null && nm != null && nm < 0
}

function pickBand(def: RatingDef, v: number): Band {
  const { bands, direction } = def
  for (const b of bands) {
    if (b.at == null) return b
    if (direction === 'up' ? v >= b.at : v < b.at) return b
  }
  return bands[bands.length - 1]
}

/**
 * Rates one metric value. `metrics` is the whole payload, used only to spot a
 * loss-maker whose P/E Yahoo left out. Returns null when there is no value or
 * the metric isn't rated (P/B, institutional ownership).
 */
export function rate(
  key: string,
  value: number | 'SELF_FUNDING' | null | undefined,
  metrics?: Partial<Metrics> | null,
): Rating | null {
  const def = (RATING_DEFS as Record<string, RatingDef | undefined>)[key]
  if (!def) return null
  if (value === 'SELF_FUNDING')
    return { label: 'Self-Funding', tone: 'good', score: 100, note: 'Free cash flow is positive.' }
  const isPe = key === 'forward_pe' || key === 'trailing_pe'
  if (isPe && value == null && key === 'forward_pe' && isLossMaking(metrics)) return LOSS_MAKING
  if (value == null || Number.isNaN(value)) return null
  if (isPe && value <= 0) return LOSS_MAKING
  // negative equity makes D/E meaningless
  if (key === 'debt_to_equity' && value < 0) return null
  const b = pickBand(def, value)
  return { label: b.label, tone: b.tone, score: b.score ?? 0, note: b.note?.(value) ?? '' }
}

/** tile/CSS colour class for a tone */
export const TONE_COLOR: Record<Tone, 'green' | '' | 'yellow' | 'red'> = {
  good: 'green',
  ok: '',
  watch: 'yellow',
  bad: 'red',
}

export const TONE_WORD: Record<Tone, string> = {
  good: 'Strength',
  ok: 'Neutral',
  watch: 'Weak spot',
  bad: 'Major risk',
}

function fmtThreshold(unit: RatingDef['unit'], v: number): string {
  if (unit === 'pct') return `${+(v * 100).toFixed(1)}%`
  if (unit === 'usdB')
    return v === 0 ? '$0' : `${v < 0 ? '-' : ''}$${+Math.abs(v / 1e9).toFixed(1)}B`
  if (unit === 'years') return `${v} yrs`
  if (unit === 'x') return `${v}×`
  return `${v}`
}

export interface ScaleStep {
  range: string
  label: string
  tone: Tone
}

/** The tooltip scale for a metric, generated from the same bands that colour it. */
export function scaleFor(key: string): ScaleStep[] {
  const def = (RATING_DEFS as Record<string, RatingDef | undefined>)[key]
  if (!def) return []
  const f = (v: number) => fmtThreshold(def.unit, v)
  // P/E's loss-making case sits outside the bands
  const steps: ScaleStep[] = []
  def.bands.forEach((b, i) => {
    const prev = def.bands[i - 1]?.at
    let range: string
    if (def.direction === 'up') {
      if (b.at == null) range = `< ${f(prev as number)}`
      else if (prev == null) range = `≥ ${f(b.at)}`
      else range = `${f(b.at)} – ${f(prev)}`
    } else {
      if (b.at == null) range = `≥ ${f(prev as number)}`
      else if (prev == null) range = `< ${f(b.at)}`
      else range = `${f(prev)} – ${f(b.at)}`
    }
    steps.push({ range, label: b.label, tone: b.tone })
  })
  if (key === 'forward_pe' || key === 'trailing_pe')
    steps.push({ range: 'Negative / none', label: 'Loss-Making', tone: 'bad' })
  if (key === 'cash_runway')
    steps.unshift({ range: 'FCF ≥ 0', label: 'Self-Funding', tone: 'good' })
  return steps
}
