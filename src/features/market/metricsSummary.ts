// shared verdict color keyword -> hex (matches CSS vars in variables.css)
import type { Metrics } from '../../types/api'
import { rate, TONE_COLOR, type RatedKey, type Tone } from './ratings'

export { isLossMaking } from './ratings'

export type VerdictColor = 'green' | 'yellow' | 'red' | 'neutral'
export type ResultColor = 'green' | 'yellow' | 'red' | ''

export interface ScoreResult {
  score: number
  label: string
  color: ResultColor
  tone: Tone
  note: string
}

export interface Verdict {
  label: string
  color: VerdictColor
  text: string
}

export interface MetricsSummary {
  score: number
  verdict: Verdict
  items: { key: keyof Metrics; label: string; result: ScoreResult | null }[]
}

type MaybeScore = ScoreResult | null

export const VERDICT_HEX: Record<VerdictColor, string> = {
  green: '#15803d',
  yellow: '#92400e',
  red: '#b91c1c',
  neutral: '#6b6a65',
}

function score(key: RatedKey & keyof Metrics, metrics: Partial<Metrics>): MaybeScore {
  const r = rate(key, metrics[key] as number | null | undefined, metrics)
  if (!r) return null
  return { score: r.score, label: r.label, color: TONE_COLOR[r.tone], tone: r.tone, note: r.note }
}

// fcf and gross margin are most predictive for long-term health; balance sheet
// carries less weight when FCF is exceptional (company can service debt easily)
function computeWeightedScore(
  warChest: MaybeScore,
  fcf: MaybeScore,
  margin: MaybeScore,
  pe: MaybeScore,
  growth: MaybeScore,
): number {
  const weights = {
    warChest: 0.15, // less weight — strong FCF can offset leverage
    fcf: 0.25, // most important: cash actually generated
    margin: 0.25, // structural moat indicator
    pe: 0.15, // valuation context
    growth: 0.2, // future trajectory
  }

  let totalWeight = 0
  let weightedSum = 0

  if (warChest) {
    weightedSum += warChest.score * weights.warChest
    totalWeight += weights.warChest
  }
  if (fcf) {
    weightedSum += fcf.score * weights.fcf
    totalWeight += weights.fcf
  }
  if (margin) {
    weightedSum += margin.score * weights.margin
    totalWeight += weights.margin
  }
  if (pe) {
    weightedSum += pe.score * weights.pe
    totalWeight += weights.pe
  }
  if (growth) {
    weightedSum += growth.score * weights.growth
    totalWeight += weights.growth
  }

  if (!totalWeight) return 0
  return Math.round(weightedSum / totalWeight)
}

const ITEM_LABELS = ['Balance Sheet', 'Cash Generation', 'Profitability', 'Valuation', 'Growth']

const listWords = (w: string[]) =>
  w.length < 2 ? (w[0] ?? '') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`

// builds a paragraph-style verdict from scores
function buildVerdict(score: number, scores: MaybeScore[]): Verdict {
  const greens = scores.filter((s) => s?.color === 'green').length
  const available = scores.filter(Boolean).length

  if (available === 0)
    return {
      label: 'Insufficient Data',
      color: 'neutral',
      text: 'Not enough metrics are available to form a meaningful assessment for this ticker.',
    }

  const [warChest, fcf, margin, pe, growth] = scores

  // two plain sentences: what the business looks like, then growth and price
  const pct = margin?.note.match(/^-?[\d.]+%/)?.[0]
  const business: string[] = []
  if (margin?.color === 'green')
    business.push(`a gross margin of ${pct ?? 'this size'} shows strong pricing power`)
  else if (margin?.color === 'red')
    business.push(`a gross margin of ${pct ?? 'this size'} leaves little room for error`)
  if (fcf?.color === 'green') business.push(`cash generation is ${fcf.label.toLowerCase()}`)
  else if (fcf?.color === 'red') business.push('cash burn is a risk to long-term solvency')
  if (warChest?.color === 'green') business.push('the balance sheet carries manageable debt')
  else if (warChest?.color === 'red') business.push('the balance sheet is under leverage pressure')

  const outlook: { text: string; good: boolean }[] = []
  if (growth?.color === 'green')
    outlook.push({ text: 'revenue is growing at a healthy pace', good: true })
  else if (growth?.color === 'red')
    outlook.push({ text: 'revenue momentum has weakened', good: false })
  if (pe?.color === 'green')
    outlook.push({ text: 'the valuation still leaves room for upside', good: true })
  else if (pe?.color === 'red')
    outlook.push({ text: 'the valuation demands flawless execution', good: false })
  else if (pe?.color === 'yellow')
    outlook.push({ text: 'the market has already priced in strong growth', good: false })

  const sentence = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}.`
  const sentences: string[] = []
  if (business.length) sentences.push(sentence(listWords(business)))
  if (outlook.length) {
    const join = outlook.length === 2 && outlook[0].good !== outlook[1].good ? ', but ' : ' and '
    sentences.push(sentence(outlook.map((o) => o.text).join(join)))
  }
  const narrative = sentences.join(' ')

  // score-aligned verdict thresholds, same scale used everywhere — a red balance
  // sheet alone shouldn't kill a company with world-class FCF/margin/growth
  const criticalRedFlags = [
    warChest?.color === 'red',
    fcf?.color === 'red',
    margin?.color === 'red',
  ].filter(Boolean).length

  // a major risk anywhere keeps the verdict off green, so the headline can't
  // say "Positive" while the Bull vs. Bear box lists a major risk
  const majorRisks = ITEM_LABELS.filter((_, i) => scores[i]?.tone === 'bad')
  if (score >= 70 && majorRisks.length && criticalRedFlags <= 1)
    return {
      label: 'Mixed but Stable',
      color: 'neutral',
      text: `${narrative} The score of ${score}/100 is strong, but ${listWords(majorRisks).toLowerCase()} ${majorRisks.length > 1 ? 'are' : 'is'} rated a major risk, which holds the verdict at mixed rather than positive.`,
    }
  if (score >= 80 && criticalRedFlags === 0)
    return {
      label: 'Strong Buy Signal',
      color: 'green',
      text: `${narrative} Overall, this is an institutionally compelling profile — strong fundamentals across every tracked dimension with no critical red flags. Suitable for core portfolio positioning.`,
    }
  if (score >= 70 && criticalRedFlags <= 1)
    return {
      label: 'Positive Outlook',
      color: 'green',
      text: `${narrative} The fundamental picture is broadly constructive with ${greens} out of ${available} metrics in healthy territory. Minor areas warrant monitoring, but there are no structural concerns that would deter a long position.`,
    }
  if (score >= 55 && criticalRedFlags <= 1)
    return {
      label: 'Mixed but Stable',
      color: 'neutral',
      text: `${narrative} The overall picture is balanced — real strengths coexist with areas of caution. This is not a screaming buy, but fundamentals are stable enough for a sized position with active monitoring of the weaker signals.`,
    }
  if (score >= 40 && criticalRedFlags <= 2)
    return {
      label: 'Proceed with Caution',
      color: 'yellow',
      text: `${narrative} Multiple caution flags are present. The risk/reward requires conviction and a higher risk tolerance — position sizing should reflect the elevated uncertainty in the underlying fundamentals.`,
    }
  if (criticalRedFlags >= 3)
    return {
      label: 'High Risk',
      color: 'red',
      text: `${narrative} With ${criticalRedFlags} critical red flags across the tracked metrics, this profile carries significant financial stress risk. Institutional risk managers would typically require a strong catalyst before initiating exposure.`,
    }
  return {
    label: 'Below Average',
    color: 'red',
    text: `${narrative} The composite score of ${score}/100 reflects weakness across multiple fundamental dimensions. Without a clear catalyst for improvement, the risk/reward is unfavorable at current levels.`,
  }
}

export function generateMetricsSummary(
  metrics: Partial<Metrics> | null | undefined,
): MetricsSummary | null {
  if (!metrics) return null

  const warChest = score('war_chest_ratio', metrics)
  const fcf = score('fcf', metrics)
  const margin = score('gross_margin', metrics)
  const pe = score('forward_pe', metrics)
  const growth = score('revenue_yoy', metrics)

  const scores = [warChest, fcf, margin, pe, growth]
  const avgScore = computeWeightedScore(warChest, fcf, margin, pe, growth)

  const verdict = buildVerdict(avgScore, scores)

  return {
    score: avgScore,
    verdict,
    items: [
      { key: 'war_chest_ratio', label: ITEM_LABELS[0], result: warChest },
      { key: 'fcf', label: ITEM_LABELS[1], result: fcf },
      { key: 'gross_margin', label: ITEM_LABELS[2], result: margin },
      { key: 'forward_pe', label: ITEM_LABELS[3], result: pe },
      { key: 'revenue_yoy', label: ITEM_LABELS[4], result: growth },
    ],
  }
}
