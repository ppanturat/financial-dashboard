// quantitative assessment engine

import { generateMetricsSummary, VERDICT_HEX } from './metricsSummary'
import { CardInfo } from './CardInfo'
import type { Tone } from './ratings'
import type { EtfHolding, Metrics } from '../../types/api'
import {
  Building2,
  Minus,
  TrendingDown,
  TrendingUp,
  Coins,
  Earth,
  Globe,
  HeartPulse,
  Info,
  Landmark,
  Rocket,
  TriangleAlert,
  Zap,
} from 'lucide-react'
import { alpha, themeColor } from '../../lib/theme'

type Stance = 'bull' | 'bear' | 'neutral'

const STANCE_STYLE: Record<Stance, { bg: string; border: string; accent: string; label: string }> =
  {
    bull: {
      bg: 'var(--green-bg)',
      border: 'var(--green-border)',
      accent: 'var(--green-text)',
      label: 'Bull case leads',
    },
    bear: {
      bg: 'var(--red-bg)',
      border: 'var(--red-border)',
      accent: 'var(--red-text)',
      label: 'Bear case leads',
    },
    neutral: {
      bg: 'var(--surface-2)',
      border: 'var(--border)',
      accent: 'var(--muted)',
      label: 'Mixed',
    },
  }

const listTitles = (items: { title: string }[]) => {
  const t = items.map((i) => i.title.toLowerCase())
  return t.length < 2 ? (t[0] ?? '') : `${t.slice(0, -1).join(', ')} and ${t[t.length - 1]}`
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * The closing line of the card. It sums up the bull/bear points above (which
 * the Metrics Summary card doesn't show) instead of repeating that card's text.
 */
function buildFinalVerdict(sweep: SweepItem[], stance: Stance, score: number): string {
  const bulls = sweep.filter((s) => s.type === 'Bull')
  const bears = sweep.filter((s) => s.type === 'Bear' || s.type === 'Risk')
  const risks = sweep.filter((s) => s.type === 'Risk')
  const neutrals = sweep.length - bulls.length - bears.length
  const tally = `Score ${score}/100 from ${bulls.length} bull, ${bears.length} bear and ${neutrals} neutral point${neutrals === 1 ? '' : 's'}.`

  const parts = [tally]
  if (bulls.length) parts.push(`The upside rests on ${listTitles(bulls)}.`)
  if (bears.length)
    parts.push(`The main risk${bears.length > 1 ? 's are' : ' is'} ${listTitles(bears)}.`)
  if (risks.length) {
    parts.push(
      `${listTitles(risks).replace(/^./, (c) => c.toUpperCase())} ${risks.length > 1 ? 'are' : 'is'} a major risk: weigh that before anything else.`,
    )
  } else if (stance === 'bull') {
    parts.push('On balance the strengths outweigh the risks; keep an eye on the weaker points.')
  } else if (stance === 'bear') {
    parts.push('On balance the risks outweigh the strengths; wait for them to improve first.')
  } else {
    parts.push('Strengths and risks are evenly matched; neither side has the edge yet.')
  }
  return parts.join(' ')
}

type SweepType = 'Bull' | 'Neutral' | 'Bear' | 'Risk'
interface SweepItem {
  title: string
  type: SweepType
  text: string
}

/** each tone of the shared ratings maps to exactly one bull/bear point */
const TONE_TO_TYPE: Record<Tone, SweepType> = {
  good: 'Bull',
  ok: 'Neutral',
  watch: 'Bear',
  bad: 'Risk',
}

const SWEEP_TITLES: Partial<Record<keyof Metrics, string>> = {
  war_chest_ratio: 'Liquidity & Solvency',
  fcf: 'Capital Generation',
  gross_margin: 'Unit Economics',
  forward_pe: 'Valuation Profile',
  revenue_yoy: 'Growth Velocity',
}

// what each tone means for the investment case, per metric
const SWEEP_TEXT: Record<string, Record<Tone, string>> = {
  war_chest_ratio: {
    good: 'Cash covers debt, so the company is insulated from credit-market stress and keeps room to invest.',
    ok: 'Cash nearly covers debt. No near-term pressure, but less room to manoeuvre if conditions tighten.',
    watch: 'The cash buffer is thin against debt, which limits options in a tight credit market.',
    bad: 'Cash covers well under half of debt, raising refinancing risk or the chance of a dilutive raise.',
  },
  fcf: {
    good: 'The business generates its own cash and does not depend on outside funding.',
    ok: 'Cash flow is roughly breakeven: self-sustaining, but with little surplus.',
    watch:
      'The company is burning cash. That can work for a growing business, but it needs execution or reserves.',
    bad: 'Heavy cash burn makes the company dependent on raising new money.',
  },
  gross_margin: {
    good: 'Margins point to real pricing power and room to absorb cost increases.',
    ok: 'Margins are typical for manufacturing or retail: workable, but no strong moat.',
    watch: 'Thin margins leave little room for error if input costs rise.',
    bad: 'Margins are too thin, or negative, to support overheads over time.',
  },
  forward_pe: {
    good: 'The price leaves a margin of safety if earnings hold up.',
    ok: 'The valuation is in a normal range: the market expects steady delivery, not perfection.',
    watch: 'The valuation already assumes strong growth, so a miss could hit the price.',
    bad: 'The valuation is stretched, or there are no profits to value, so the price rests on future results.',
  },
  revenue_yoy: {
    good: 'Revenue is growing at a healthy pace, a clear demand signal.',
    ok: 'Growth is steady but modest. Watch for any slowdown.',
    watch: 'Revenue is close to flat, which can mean a saturated market or lost share.',
    bad: 'Revenue is shrinking, a sign of falling demand that has to be reversed.',
  },
}

function runFundamentalSweep(metrics: Partial<Metrics> | null | undefined = {}) {
  const summary = generateMetricsSummary(metrics)
  if (!summary || summary.items.every((i) => !i.result)) return null

  const sweep: SweepItem[] = summary.items
    .filter((i) => i.result)
    .map((i) => {
      const r = i.result!
      return {
        title: SWEEP_TITLES[i.key] ?? i.label,
        type: TONE_TO_TYPE[r.tone],
        // the Metrics Summary already shows each note; here, what it means for the case
        text: `${r.label}. ${SWEEP_TEXT[i.key]?.[r.tone] ?? ''}`.trim(),
      }
    })

  const { score, verdict } = summary
  const verdictColor = themeColor(VERDICT_HEX[verdict.color] ?? VERDICT_HEX.neutral)

  // the box follows the verdict, so its colour can never contradict the badge
  const stance: Stance =
    verdict.color === 'green' ? 'bull' : verdict.color === 'neutral' ? 'neutral' : 'bear'
  const bulls = sweep.filter((s) => s.type === 'Bull').length
  const bears = sweep.filter((s) => s.type === 'Bear').length
  const risks = sweep.filter((s) => s.type === 'Risk')
  const riskWords = risks.length
    ? `${plural(risks.length, 'major risk')} (${listTitles(risks)})`
    : 'no major risks'
  const tally = `${plural(bulls, 'strength')}, ${plural(bears, 'weak spot')} and ${riskWords}`
  let probabilityText: string
  if (stance === 'bull') probabilityText = `The bull case leads: ${tally}.`
  else if (stance === 'bear') probabilityText = `The bear case leads: ${tally}.`
  else if (risks.length)
    probabilityText = `Mixed: ${tally}. The strengths lift the score, but a major risk keeps the verdict from turning positive.`
  else
    probabilityText = `Mixed: ${tally}. Once each point is weighted, neither side has a clear edge.`

  const closer = buildFinalVerdict(sweep, stance, score)

  return { sweep, probabilityText, stance, verdict: verdict.label, score, verdictColor, closer }
}

// ETF analysis engine

const KNOWN_ETF_PROFILES = {
  // broad market
  VOO: {
    name: 'Vanguard S&P 500',
    expense: 0.0003,
    category: 'broad',
    benchmark: 'S&P 500',
    style: 'Passive Blend',
    totalHoldings: 505,
  },
  SPY: {
    name: 'SPDR S&P 500',
    expense: 0.0009,
    category: 'broad',
    benchmark: 'S&P 500',
    style: 'Passive Blend',
    totalHoldings: 505,
  },
  IVV: {
    name: 'iShares Core S&P 500',
    expense: 0.0003,
    category: 'broad',
    benchmark: 'S&P 500',
    style: 'Passive Blend',
    totalHoldings: 505,
  },
  VTI: {
    name: 'Vanguard Total Market',
    expense: 0.0003,
    category: 'broad',
    benchmark: 'Total US Market',
    style: 'Passive Blend',
    totalHoldings: 3750,
  },
  SCHB: {
    name: 'Schwab US Broad Market',
    expense: 0.0003,
    category: 'broad',
    benchmark: 'Total US Market',
    style: 'Passive Blend',
    totalHoldings: 2500,
  },
  // growth / tech
  QQQ: {
    name: 'Invesco QQQ (Nasdaq-100)',
    expense: 0.002,
    category: 'growth',
    benchmark: 'Nasdaq-100',
    style: 'Passive Growth',
    totalHoldings: 101,
  },
  VGT: {
    name: 'Vanguard IT Sector',
    expense: 0.001,
    category: 'growth',
    benchmark: 'MSCI US IMI IT',
    style: 'Passive Growth',
    totalHoldings: 320,
  },
  XLK: {
    name: 'SPDR Technology Select',
    expense: 0.0013,
    category: 'growth',
    benchmark: 'S&P 500 Tech',
    style: 'Passive Growth',
    totalHoldings: 65,
  },
  ARKK: {
    name: 'ARK Innovation',
    expense: 0.0075,
    category: 'growth',
    benchmark: 'None',
    style: 'Active Growth',
    totalHoldings: 35,
  },
  SOXX: {
    name: 'iShares Semiconductor',
    expense: 0.0035,
    category: 'growth',
    benchmark: 'ICE Semiconductor',
    style: 'Passive Growth',
    totalHoldings: 30,
  },
  SMH: {
    name: 'VanEck Semiconductor',
    expense: 0.0035,
    category: 'growth',
    benchmark: 'MVIS Semiconductor',
    style: 'Passive Growth',
    totalHoldings: 25,
  },
  // dividend / income
  VYM: {
    name: 'Vanguard High Dividend Yield',
    expense: 0.0006,
    category: 'dividend',
    benchmark: 'FTSE High Dividend',
    style: 'Passive Income',
    totalHoldings: 450,
  },
  SCHD: {
    name: 'Schwab US Dividend Equity',
    expense: 0.0006,
    category: 'dividend',
    benchmark: 'Dow Jones 100 Div',
    style: 'Passive Income',
    totalHoldings: 100,
  },
  DVY: {
    name: 'iShares Select Dividend',
    expense: 0.0038,
    category: 'dividend',
    benchmark: 'Dow Jones Select Div',
    style: 'Passive Income',
    totalHoldings: 100,
  },
  VIG: {
    name: 'Vanguard Dividend Appreciation',
    expense: 0.0006,
    category: 'dividend',
    benchmark: 'S&P US Div Growers',
    style: 'Passive Income',
    totalHoldings: 315,
  },
  // international
  VEA: {
    name: 'Vanguard Developed Markets',
    expense: 0.0005,
    category: 'intl',
    benchmark: 'FTSE Developed ex-US',
    style: 'Passive Intl',
    totalHoldings: 4000,
  },
  VWO: {
    name: 'Vanguard Emerging Markets',
    expense: 0.0008,
    category: 'intl',
    benchmark: 'FTSE Emerging',
    style: 'Passive Intl',
    totalHoldings: 5000,
  },
  EEM: {
    name: 'iShares MSCI Emerging Mkts',
    expense: 0.007,
    category: 'intl',
    benchmark: 'MSCI Emerging',
    style: 'Passive Intl',
    totalHoldings: 1200,
  },
  IEFA: {
    name: 'iShares Core MSCI EAFE',
    expense: 0.0007,
    category: 'intl',
    benchmark: 'MSCI EAFE',
    style: 'Passive Intl',
    totalHoldings: 3000,
  },
  // bonds
  BND: {
    name: 'Vanguard Total Bond Market',
    expense: 0.0003,
    category: 'bond',
    benchmark: 'Bloomberg US Agg',
    style: 'Passive Fixed Income',
    totalHoldings: 10000,
  },
  AGG: {
    name: 'iShares Core US Aggregate',
    expense: 0.0003,
    category: 'bond',
    benchmark: 'Bloomberg US Agg',
    style: 'Passive Fixed Income',
    totalHoldings: 10000,
  },
  TLT: {
    name: 'iShares 20+ Year Treasury',
    expense: 0.0015,
    category: 'bond',
    benchmark: '20+ Yr Treasury',
    style: 'Passive Fixed Income',
    totalHoldings: 40,
  },
  HYG: {
    name: 'iShares iBoxx High Yield',
    expense: 0.0048,
    category: 'bond',
    benchmark: 'Markit iBoxx HY',
    style: 'Passive Fixed Income',
    totalHoldings: 1200,
  },
  LQD: {
    name: 'iShares Investment Grade Corp',
    expense: 0.0014,
    category: 'bond',
    benchmark: 'Markit iBoxx IG',
    style: 'Passive Fixed Income',
    totalHoldings: 2500,
  },
}

const TECH_TICKERS = new Set([
  'AAPL',
  'MSFT',
  'NVDA',
  'GOOGL',
  'GOOG',
  'META',
  'AMZN',
  'AVGO',
  'TSM',
  'ASML',
  'AMD',
  'INTC',
  'ORCL',
  'CRM',
  'ADBE',
  'QCOM',
  'TXN',
  'AMAT',
  'LRCX',
  'KLAC',
])
const HEALTH_TICKERS = new Set([
  'JNJ',
  'UNH',
  'LLY',
  'ABBV',
  'PFE',
  'MRK',
  'TMO',
  'ABT',
  'DHR',
  'BMY',
  'AMGN',
  'GILD',
  'ISRG',
  'REGN',
  'VRTX',
  'BSX',
  'ELV',
  'CI',
  'CVS',
  'HUM',
])
const FINANCE_TICKERS = new Set([
  'BRK-B',
  'JPM',
  'V',
  'MA',
  'BAC',
  'WFC',
  'GS',
  'MS',
  'BLK',
  'SCHW',
  'AXP',
  'USB',
  'PNC',
  'TFC',
  'COF',
  'ICE',
  'CME',
  'MMC',
  'AON',
  'SPGI',
])
const ENERGY_TICKERS = new Set([
  'XOM',
  'CVX',
  'COP',
  'SLB',
  'EOG',
  'OXY',
  'PSX',
  'VLO',
  'MPC',
  'KMI',
  'WMB',
  'PXD',
  'DVN',
  'HES',
  'FANG',
])

function analyseEtf(ticker: string, holdings: EtfHolding[] | null | undefined) {
  const t = ticker.toUpperCase()
  const profile = KNOWN_ETF_PROFILES[t as keyof typeof KNOWN_ETF_PROFILES] || null

  const tickers = (holdings || []).map((h) => h.ticker?.toUpperCase())
  const top10Weight = (holdings || []).slice(0, 10).reduce((s, h) => s + (h.weight || 0), 0)
  const top1Weight = (holdings || [])[0]?.weight || 0

  const trueHoldingCount = profile?.totalHoldings || (holdings || []).length

  const techCount = tickers.filter((tkr) => TECH_TICKERS.has(tkr)).length
  const healthCount = tickers.filter((tkr) => HEALTH_TICKERS.has(tkr)).length
  const financeCount = tickers.filter((tkr) => FINANCE_TICKERS.has(tkr)).length
  const energyCount = tickers.filter((tkr) => ENERGY_TICKERS.has(tkr)).length

  let category = profile?.category
  if (!category) {
    if (techCount >= 3) category = 'growth'
    else if (healthCount >= 3) category = 'health'
    else if (financeCount >= 3) category = 'finance'
    else if (energyCount >= 3) category = 'energy'
    else category = 'broad'
  }

  const expense = profile?.expense ?? null
  let expenseRating = null,
    expenseColor = null,
    expenseNote = null
  if (expense != null) {
    const expensePctStr = (expense * 100).toFixed(2)
    if (expense <= 0.0005) {
      expenseRating = 'Ultra-Low'
      expenseColor = 'var(--green)'
      expenseNote = `${expensePctStr}% management fee. This marks an industry-leading cost structure that maximizes capital compounding velocity over a 10-to-30 year timeline. By losing virtually nothing to administrative frictional leakage, your capital retains total transactional efficiency and captures the complete un-diluted index risk premium.`
    } else if (expense <= 0.0015) {
      expenseRating = 'Low'
      expenseColor = 'var(--green-light)'
      expenseNote = `${expensePctStr}% management fee. Highly competitive cost-to-exposure structure. Long-term fee friction remains entirely negligible, allowing underlying asset appreciation to drive portfolio compounding without notable performance drag.`
    } else if (expense <= 0.004) {
      expenseRating = 'Moderate'
      expenseColor = 'var(--yellow)'
      expenseNote = `${expensePctStr}% management fee. Acceptable threshold for specialized thematic or sector-targeted funds. However, over multi-decade horizons, this structural leakage requires consistent sector outperformance to compensate for the fee headwind against ultra-low-cost broad market wrappers.`
    } else if (expense <= 0.0075) {
      expenseRating = 'High'
      expenseColor = 'var(--orange)'
      expenseNote = `${expensePctStr}% management fee. Highly elevated expense drag. You are surrendering approximately ~$${(expense * 10000).toFixed(0)} for every $10,000 invested annually to fund operations. This creates a persistent structural leak that severely undermines long-term compounding efficiency unless the manager generates major structural alpha.`
    } else {
      expenseRating = 'Very High'
      expenseColor = 'var(--red)'
      expenseNote = `${expensePctStr}% management fee. Punishing fee architecture that represents a serious structural flag. This intense friction directly cannibalizes real historical equity returns, forcing the underlying assets to severely beat benchmark alternatives simply to break even after fund overhead.`
    }
  }

  let concentrationRating, concentrationColor, concentrationNote
  if (top1Weight > 0.15) {
    concentrationRating = 'Very High'
    concentrationColor = 'var(--red)'
    concentrationNote = `Extreme structural concentration: a single name commands ${(top1Weight * 100).toFixed(1)}% of the entire fund. This builds a systemic vulnerability, binding your portfolio returns directly to single-firm operational flaws, earnings misses, or regulatory/antitrust volatility. A sudden 20% drawdown in this leading component unilaterally moves the entire fund by ~${(top1Weight * 20).toFixed(1)}%, breaking broad economic diversification.`
  } else if (top1Weight > 0.1) {
    concentrationRating = 'High'
    concentrationColor = 'var(--orange)'
    concentrationNote = `Significant single-stock exposure with the top asset anchoring ${(top1Weight * 100).toFixed(1)}% of capital. With the top 10 assets dominating ${(top10Weight * 100).toFixed(0)}% of the total index, this vehicle acts as a concentrated macro proxy for tech-titan momentum rather than providing true structural market insulation.`
  } else if (top10Weight > 0.55) {
    concentrationRating = 'Moderate'
    concentrationColor = 'var(--yellow)'
    concentrationNote = `Top 10 components control ${(top10Weight * 100).toFixed(0)}% of aggregated assets. Performance is actively dictated by a select cohort of institutional heavyweights, striking a functional balance between concentrated growth themes and baseline structural asset protection.`
  } else {
    concentrationRating = 'Well-Spread'
    concentrationColor = 'var(--green)'
    concentrationNote = `Genuinely diversified architecture. The top 10 components constitute only ${(top10Weight * 100).toFixed(0)}% of total capital allocations. The individual blast radius of corporate operational failures or sector shocks is thoroughly dampened, offering true broad-market macro insulation.`
  }

  let breadthNote
  if (trueHoldingCount === 0) breadthNote = null
  else if (trueHoldingCount < 30)
    breadthNote = `Narrow Diversification — Highly concentrated baseline of just ${trueHoldingCount} structural positions.`
  else if (trueHoldingCount < 100)
    breadthNote = `Focused Breadth — ${trueHoldingCount} unique positions, creating targeted exposure without over-diluting conviction.`
  else if (trueHoldingCount < 500)
    breadthNote = `Balanced Breadth — Robust allocation across ${trueHoldingCount} corporate equities to distribute underlying idiosyncratic risks.`
  else
    breadthNote = `Broad Systemic Breadth — Institutional-scale diversification tracking ${trueHoldingCount}+ components for complete macroeconomic representation.`

  const CATEGORY_META = {
    broad: {
      label: 'Broad Market',
      icon: Globe,
      color: 'var(--indigo)',
      riskLevel: 'Medium',
      riskColor: 'var(--yellow)',
      tagline: 'Tracks the overall market. Returns mirror broad economic growth.',
      volatility: 'Medium',
      interestRateSensitivity: 'Low',
      bestFor: 'Passive investors, long-term core holdings, simplicity seekers',
    },
    growth: {
      label: 'Growth / Tech',
      icon: Rocket,
      color: 'var(--blue)',
      riskLevel: 'High',
      riskColor: 'var(--red)',
      tagline:
        'Tech & high-growth tilt. High upside, high beta — amplified swings in both directions.',
      volatility: 'High',
      interestRateSensitivity: 'High',
      bestFor: 'Growth investors with long horizons comfortable with drawdowns > 30%',
    },
    dividend: {
      label: 'Dividend Income',
      icon: Coins,
      color: 'var(--green)',
      riskLevel: 'Low-Med',
      riskColor: 'var(--green-light)',
      tagline: 'Selected for dividend consistency. Lower volatility, steady income stream.',
      volatility: 'Low–Medium',
      interestRateSensitivity: 'Medium',
      bestFor: 'Income-seekers, retirees, investors wanting regular cash distributions',
    },
    intl: {
      label: 'International',
      icon: Earth,
      color: 'var(--cyan)',
      riskLevel: 'Medium',
      riskColor: 'var(--yellow)',
      tagline:
        'Non-US exposure. Adds diversification but introduces currency and geopolitical risk.',
      volatility: 'Medium–High',
      interestRateSensitivity: 'Low',
      bestFor: 'Investors reducing US home-country bias, geographic diversification',
    },
    bond: {
      label: 'Fixed Income',
      icon: Landmark,
      color: 'var(--purple)',
      riskLevel: 'Low',
      riskColor: 'var(--green)',
      tagline: 'Returns driven by interest rates, not equity markets. Capital preservation focus.',
      volatility: 'Low',
      interestRateSensitivity: 'Very High',
      bestFor: 'Conservative investors, equity hedges, capital preservation',
    },
    health: {
      label: 'Healthcare',
      icon: HeartPulse,
      color: 'var(--emerald)',
      riskLevel: 'Medium',
      riskColor: 'var(--yellow)',
      tagline:
        'Defensive sector. Lower cyclicality but exposed to drug pricing and regulatory risk.',
      volatility: 'Medium',
      interestRateSensitivity: 'Low',
      bestFor: 'Defensive tilts, aging population thesis, diversification away from tech',
    },
    finance: {
      label: 'Financials',
      icon: Building2,
      color: 'var(--blue-strong)',
      riskLevel: 'Med-High',
      riskColor: 'var(--orange)',
      tagline:
        'Tied to credit cycles and rate spreads. Benefits from rising rates, suffers in recessions.',
      volatility: 'Medium–High',
      interestRateSensitivity: 'High',
      bestFor: 'Rate-rising environments, value investors, cyclical tilts',
    },
    energy: {
      label: 'Energy',
      icon: Zap,
      color: 'var(--amber)',
      riskLevel: 'High',
      riskColor: 'var(--red)',
      tagline:
        'Highly cyclical. Returns dominated by oil/gas price swings and global supply dynamics.',
      volatility: 'High',
      interestRateSensitivity: 'Low',
      bestFor: 'Commodity cycle plays, inflation hedges, energy transition exposure',
    },
  }

  const meta = CATEGORY_META[category as keyof typeof CATEGORY_META] || CATEGORY_META['broad']

  const risks = []
  if (top1Weight > 0.12)
    risks.push({
      label: 'Concentration Risk',
      detail: `Single name is ${(top1Weight * 100).toFixed(1)}% of the fund`,
      severity: 'warn',
    })
  if (expense != null && expense > 0.004)
    risks.push({
      label: 'High Fee Drag',
      detail: `${(expense * 100).toFixed(2)}% annual cost erodes compounding`,
      severity: 'warn',
    })
  if (category === 'growth')
    risks.push({
      label: 'Rate Sensitivity',
      detail: 'Growth/tech valuations compress when rates rise',
      severity: 'info',
    })
  if (category === 'bond')
    risks.push({
      label: 'Duration Risk',
      detail: 'Long-duration bonds fall when interest rates rise',
      severity: 'info',
    })
  if (category === 'intl')
    risks.push({
      label: 'Currency Risk',
      detail: 'Returns affected by USD strengthening vs foreign currencies',
      severity: 'info',
    })
  if (category === 'energy')
    risks.push({
      label: 'Commodity Cyclicality',
      detail: 'Highly dependent on oil & gas price direction',
      severity: 'warn',
    })
  if (profile?.style?.startsWith('Active'))
    risks.push({
      label: 'Active Management Risk',
      detail: 'Manager skill risk; historically active funds underperform over 10yr+',
      severity: 'warn',
    })

  return {
    category,
    meta,
    profile,
    expense,
    expenseRating,
    expenseColor,
    expenseNote,
    concentrationRating,
    concentrationColor,
    concentrationNote,
    breadthNote,
    risks,
    top1Weight,
    top10Weight,
    holdingCount: trueHoldingCount,
  }
}

// sub-components

interface EtfFullWidthMetricProps {
  label: string
  value: string
  valueColor?: string | null
  description?: string | null
  borderColor?: string | null
}

function EtfFullWidthMetric({
  label,
  value,
  valueColor,
  description,
  borderColor,
}: EtfFullWidthMetricProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
        borderTop: `3px solid ${borderColor || 'var(--border)'}`,
        borderRadius: 8,
        padding: '14px 18px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
      >
        <span
          style={{
            fontSize: 'var(--fs-sm)',
            fontWeight: 700,
            color: 'var(--muted)',
            textTransform: 'uppercase',
            letterSpacing: '.07em',
          }}
        >
          {label}
        </span>
        <span
          style={{
            fontSize: 'var(--fs-md)',
            fontWeight: 700,
            color: valueColor || 'var(--text)',
            fontFamily: 'var(--font-body)',
          }}
        >
          {value}
        </span>
      </div>
      {description && (
        <div
          style={{ fontSize: 'var(--fs-md)', color: 'var(--text)', lineHeight: 1.6, opacity: 0.9 }}
        >
          {description}
        </div>
      )}
    </div>
  )
}

function RiskSignal({
  label,
  detail,
  severity,
}: {
  label: string
  detail: string
  severity: string
}) {
  const color = severity === 'warn' ? 'var(--orange)' : 'var(--indigo)'
  const bg =
    severity === 'warn'
      ? 'color-mix(in srgb, var(--orange) 8%, transparent)'
      : 'color-mix(in srgb, var(--indigo) 8%, transparent)'
  const Icon = severity === 'warn' ? TriangleAlert : Info
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 8,
        background: bg,
        border: `1px solid ${alpha(color, '33')}`,
        borderRadius: 6,
        padding: '10px 12px',
      }}
    >
      <Icon size={14} color={color} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
      <div>
        <div style={{ fontSize: 'var(--fs-md)', fontWeight: 700, color }}>{label}</div>
        <div
          style={{
            fontSize: 'var(--fs-sm)',
            color: 'var(--text)',
            marginTop: 4,
            lineHeight: 1.5,
            opacity: 0.9,
          }}
        >
          {detail}
        </div>
      </div>
    </div>
  )
}

function AssessmentBadge({ type }: { type: string }) {
  const badgeMap = {
    Bull: {
      bg: 'color-mix(in srgb, var(--green) 8%, transparent)',
      border: 'color-mix(in srgb, var(--green) 20%, transparent)',
      color: 'var(--green)',
      icon: TrendingUp,
    },
    // same colours as the metric tiles: grey neutral, yellow weak spot, red major risk
    Neutral: {
      bg: 'var(--surface-2)',
      border: 'var(--border)',
      color: 'var(--muted)',
      icon: Minus,
    },
    Bear: {
      bg: 'color-mix(in srgb, var(--yellow) 8%, transparent)',
      border: 'color-mix(in srgb, var(--yellow) 20%, transparent)',
      color: 'var(--yellow)',
      icon: TrendingDown,
    },
    Risk: {
      bg: 'color-mix(in srgb, var(--red) 8%, transparent)',
      border: 'color-mix(in srgb, var(--red) 20%, transparent)',
      color: 'var(--red)',
      icon: TriangleAlert,
    },
  }

  const style = badgeMap[type as keyof typeof badgeMap]
  if (!style) return null

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 80,
        height: 22,
        borderRadius: 12,
        background: style.bg,
        border: `1px solid ${style.border}`,
        color: style.color,
        fontSize: 'var(--fs-2xs)',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '.05em',
        flexShrink: 0,
      }}
    >
      <style.icon size={11} strokeWidth={2.5} style={{ marginRight: 4 }} aria-hidden="true" />
      {type}
    </div>
  )
}

function EtfHoldingsBreakdown({ holdings }: { holdings: EtfHolding[] | null | undefined }) {
  if (!holdings?.length) return null
  const topHoldings = holdings.slice(0, 10)
  const maxPct = topHoldings[0]?.weight || 1
  const BAR_COLORS = [
    'var(--blue)',
    '#3b82f6',
    '#60a5fa',
    '#93c5fd',
    'var(--blue-border)',
    'var(--indigo)',
    '#818cf8',
    '#a5b4fc',
    '#c7d2fe',
    '#e0e7ff',
  ]

  return (
    <div style={{ marginTop: 24 }}>
      <div
        style={{
          fontSize: 'var(--fs-xs)',
          fontWeight: 700,
          color: 'var(--muted)',
          letterSpacing: '.08em',
          textTransform: 'uppercase',
          marginBottom: 14,
        }}
      >
        Top Holdings
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        {topHoldings.map((h, i) => (
          <div key={h.ticker || i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--fs-sm)',
                fontWeight: 700,
                color: 'var(--text)',
                minWidth: 52,
                flexShrink: 0,
              }}
            >
              {h.ticker}
            </span>
            <div
              style={{
                flex: 1,
                height: 8,
                background: 'var(--surface-2)',
                borderRadius: 4,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  borderRadius: 4,
                  width: `${(h.weight / maxPct) * 100}%`,
                  background: BAR_COLORS[i] || BAR_COLORS[BAR_COLORS.length - 1],
                  transition: 'width .5s ease',
                }}
              />
            </div>
            <span
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--fs-sm)',
                color: 'var(--faint)',
                minWidth: 42,
                textAlign: 'right',
                flexShrink: 0,
              }}
            >
              {(h.weight * 100).toFixed(1)}%
            </span>
            {h.name && (
              <span
                style={{
                  fontSize: 'var(--fs-sm)',
                  color: 'var(--faint)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  maxWidth: 160,
                  flexShrink: 1,
                }}
              >
                {h.name}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// main ETF card

function EtfAnalysisCard({
  ticker,
  etfHoldings,
}: {
  ticker: string
  etfHoldings: EtfHolding[] | null | undefined
}) {
  const hasHoldings = (etfHoldings?.length ?? 0) > 0
  const analysis = analyseEtf(ticker, hasHoldings ? etfHoldings : [])
  const {
    meta,
    profile,
    expenseRating,
    expenseColor,
    expenseNote,
    concentrationRating,
    concentrationColor,
    concentrationNote,
    breadthNote,
    risks,
  } = analysis

  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderTop: '3px solid var(--ink)',
        borderRadius: 'var(--r)',
        padding: '24px',
        boxSizing: 'border-box',
      }}
    >
      {/* ── Header ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span
            style={{
              fontSize: 'var(--fs-2xs)',
              fontWeight: 700,
              color: 'var(--on-ink)',
              background: 'var(--ink)',
              padding: '4px 10px',
              borderRadius: 4,
              textTransform: 'uppercase',
              letterSpacing: '.06em',
            }}
          >
            Fund Analysis
          </span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--fs-md)',
              color: 'var(--faint)',
            }}
          >
            {ticker} · ETF
          </span>
        </div>
        <span
          style={{
            fontSize: 'var(--fs-sm)',
            fontWeight: 700,
            padding: '6px 14px',
            borderRadius: 24,
            color: meta.color,
            background: alpha(meta.color, '18'),
            border: `1px solid ${alpha(meta.color, '44')}`,
          }}
        >
          <meta.icon size={14} aria-hidden="true" /> {meta.label}
        </span>
      </div>

      {/* ── Tagline & Profile ── */}
      <div style={{ marginBottom: 24 }}>
        <p
          style={{
            fontSize: 'var(--fs-base)',
            color: 'var(--text)',
            lineHeight: 1.65,
            margin: '0 0 8px',
            fontWeight: 500,
          }}
        >
          {meta.tagline}
        </p>
        {profile?.name && (
          <p
            style={{
              fontSize: 'var(--fs-md)',
              color: 'var(--muted)',
              margin: 0,
              fontStyle: 'italic',
            }}
          >
            {profile.name}
            {profile.benchmark ? ` · Tracks: ${profile.benchmark}` : ''}
            {profile.style ? ` · ${profile.style}` : ''}
          </p>
        )}
      </div>

      {/* ── Full-Width Stacked Metrics ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
        {expenseRating && (
          <EtfFullWidthMetric
            label="Expense Ratio Efficiency"
            value={expenseRating}
            valueColor={expenseColor}
            borderColor={expenseColor}
            description={expenseNote}
          />
        )}
        <EtfFullWidthMetric
          label="Index Concentration Structural Risk"
          value={concentrationRating}
          valueColor={concentrationColor}
          borderColor={concentrationColor}
          description={concentrationNote}
        />
        <EtfFullWidthMetric
          label="Volatility & Asset Breadth"
          value={meta.volatility}
          valueColor={meta.riskColor}
          borderColor={meta.riskColor}
          description={breadthNote}
        />
      </div>

      {/* ── Risk signals ── */}
      {risks.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <div
            style={{
              fontSize: 'var(--fs-xs)',
              fontWeight: 700,
              color: 'var(--muted)',
              letterSpacing: '.08em',
              textTransform: 'uppercase',
              marginBottom: 10,
            }}
          >
            Systemic Risk Signals
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {risks.map((r, i) => (
              <RiskSignal key={i} {...r} />
            ))}
          </div>
        </div>
      )}

      {/* ── Best suited for ── */}
      <div
        style={{
          fontSize: 'var(--fs-md)',
          color: 'var(--text)',
          lineHeight: 1.6,
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: '14px 18px',
          marginBottom: hasHoldings ? 0 : 0,
        }}
      >
        <strong style={{ color: 'var(--text)', fontWeight: 700 }}>
          Optimal Portfolio Strategy Fit:
        </strong>{' '}
        {meta.bestFor}
      </div>

      {/* ── Holdings breakdown ── */}
      {hasHoldings && <EtfHoldingsBreakdown holdings={etfHoldings} />}
    </div>
  )
}

// stock assessment card

interface RuleBasedAssessmentCardProps {
  ticker: string
  metrics: Partial<Metrics> | null | undefined
  isEtf: boolean
  etfHoldings: EtfHolding[] | null | undefined
  loading: boolean
}

export function RuleBasedAssessmentCard({
  ticker,
  metrics,
  isEtf,
  etfHoldings,
  loading,
}: RuleBasedAssessmentCardProps) {
  if (loading) return null

  if (isEtf) {
    return <EtfAnalysisCard ticker={ticker} etfHoldings={etfHoldings} />
  }

  const result = runFundamentalSweep(metrics)
  if (!result) return null

  const { sweep, probabilityText, stance, verdict, score, verdictColor, closer } = result
  const stanceStyle = STANCE_STYLE[stance]

  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderTop: '3px solid var(--ink)',
        borderRadius: 'var(--r)',
        padding: '24px',
        boxSizing: 'border-box',
      }}
    >
      {/* ── Header ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 24,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span
            style={{
              fontSize: 'var(--fs-2xs)',
              fontWeight: 700,
              color: '#fff',
              background: 'var(--accent)',
              padding: '4px 10px',
              borderRadius: 4,
              textTransform: 'uppercase',
              letterSpacing: '.06em',
            }}
          >
            Quantitative Assessment
          </span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--fs-md)',
              color: 'var(--faint)',
            }}
          >
            {ticker} · Rule-Based Engine
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              fontSize: 'var(--fs-sm)',
              fontWeight: 700,
              padding: '6px 14px',
              borderRadius: 24,
              color: verdictColor,
              background: alpha(verdictColor, '18'),
              border: `1px solid ${alpha(verdictColor, '44')}`,
            }}
          >
            {verdict}
          </span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--fs-md)',
              color: 'var(--faint)',
            }}
          >
            {score}/100
          </span>
        </div>
      </div>

      {/* ── Fundamental Sweep Section ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 28 }}>
        {sweep.map((item, idx) => (
          <div key={idx} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <AssessmentBadge type={item.type} />
            <div
              style={{
                fontSize: 'var(--fs-base)',
                lineHeight: 1.6,
                color: 'var(--text)',
                opacity: 0.95,
              }}
            >
              <strong style={{ color: 'var(--text)' }}>{item.title}:</strong> {item.text}
            </div>
          </div>
        ))}
      </div>

      {/* ── Bear vs. Bull Probability Check ── */}
      <div
        data-testid="probability-check"
        data-stance={stance}
        style={{
          background: stanceStyle.bg,
          border: `1px solid ${stanceStyle.border}`,
          borderTop: `3px solid ${stanceStyle.accent}`,
          borderRadius: 8,
          padding: '16px',
          marginBottom: 20,
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 6,
          }}
        >
          <span
            style={{
              fontSize: 'var(--fs-xs)',
              fontWeight: 700,
              color: stanceStyle.accent,
              letterSpacing: '.08em',
              textTransform: 'uppercase',
            }}
          >
            Bear vs. Bull Probability Check
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 'var(--fs-xs)',
              fontWeight: 700,
              color: stanceStyle.accent,
            }}
          >
            {stance === 'bull' && <TrendingUp size={14} aria-hidden="true" />}
            {stance === 'bear' && <TrendingDown size={14} aria-hidden="true" />}
            {stance === 'neutral' && <Minus size={14} aria-hidden="true" />}
            {stanceStyle.label}
          </span>
        </div>
        <div
          style={{
            fontSize: 'var(--fs-base)',
            lineHeight: 1.6,
            color: 'var(--text)',
            opacity: 0.9,
          }}
        >
          {probabilityText}
        </div>
      </div>

      {/* ── Final Verdict ── */}
      <div
        style={{
          paddingTop: 20,
          borderTop: '1px solid var(--border)',
          fontSize: 'var(--fs-base)',
          lineHeight: 1.65,
          color: 'var(--text)',
        }}
      >
        <strong style={{ color: 'var(--ink)' }}>Final Verdict:</strong> {closer}
      </div>
      <div style={{ marginTop: 16 }}>
        <CardInfo id="bullBear" />
      </div>
    </div>
  )
}
