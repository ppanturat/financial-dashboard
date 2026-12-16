/**
 * pure deterministic, rule-based assessment engine — no AI/LLM APIs, all text
 * is pre-written and triggered by mathematical thresholds on raw metrics.
 *
 * exports:
 *   runAdoptionCheck(metrics)        -> module A result or null
 *   runTerminalRedFlagSweep(metrics) -> module B result or null
 *   evaluateTechnicalSignal(ticker)  -> module C (technical trigger)
 *   calculateAltmanZScore(inputs)      -> Altman Z bankruptcy-risk model
 *   calculatePiotroskiFScore(inputs)   -> Piotroski F fundamental-strength model
 *   calculateBeneishMScore(inputs)     -> Beneish M earnings-manipulation model
 *
 * NOTE on the three quant models below: they are deliberately kept OUT of
 * the 0-100 weighted score (metricsSummary.ts). That score blends continuous
 * metrics (margins, P/E, growth) using a linear weighted average — Z/F/M are
 * categorical/binary composite models with their own internal weighting and
 * threshold semantics (a Z-Score "Grey Zone" isn't a percentage point on the
 * same scale as a P/E ratio). Folding them in would silently distort both.
 * They're surfaced instead as standalone cards (see QuantModelsCards.jsx).
 */

import { api } from '../../lib/api'
import type { AltmanInputs, BeneishInputs, Metrics, PiotroskiInputs } from '../../types/api'

type MetricsInput = Partial<Metrics>
type Severity = 'warning' | 'caution' | 'danger' | 'pass'

export interface CheckResult {
  triggered: boolean
  severity: Severity
  title: string
  text: string
}

export interface RedFlagResult extends CheckResult {
  runway: number | null
}

export interface TechnicalSignal {
  /** false when there wasn't enough price history to judge (or the API failed) */
  available: boolean
  /** date of the last completed session the signal is based on (YYYY-MM-DD) */
  asOf: string | null
  rsiCrossedUp: boolean
  aboveSMA50: boolean
  volumeSpike: boolean
  signal: boolean
  rsi: number | null
  sma50: number | null
  currentPrice: number | null
  avgVolume20: number | null
  todayVolume: number | null
}

export interface AltmanResult {
  score: number
  zone: 'safe' | 'grey' | 'distress'
  label: string
  color: string
  text: string
  components: {
    workingCapitalToAssets: number
    retainedEarningsToAssets: number
    ebitToAssets: number
    marketCapToLiabilities: number
    salesToAssets: number
  }
}

export interface PiotroskiTest {
  key: string
  label: string
  pass: boolean
}

export interface PiotroskiResult {
  score: number
  tier: string
  color: string
  text: string
  tests: PiotroskiTest[]
}

export interface BeneishResult {
  score: number
  flagged: boolean
  label: string
  color: string
  text: string
  components: Record<'dsri' | 'gmi' | 'aqi' | 'sgi' | 'depi' | 'sgai' | 'tata' | 'lvgi', number>
}

// helpers

/** formats an absolute dollar value, e.g. $4.2B, $320M */
function fmtDollars(val: number | null | undefined): string {
  if (val == null) return '?'
  const abs = Math.abs(val)
  if (abs >= 1e12) return `$${(val / 1e12).toFixed(1)}T`
  if (abs >= 1e9) return `$${(val / 1e9).toFixed(1)}B`
  if (abs >= 1e6) return `$${(val / 1e6).toFixed(0)}M`
  return `$${val.toFixed(0)}`
}

/** formats a fraction as a percentage string, e.g. 0.23 -> "23.0%" */
function fmtPct(val: number | null | undefined, decimals = 1): string {
  if (val == null) return '?%'
  return `${(val * 100).toFixed(decimals)}%`
}

// module A: adoption reality check

/**
 * rule: if revenue YoY growth < 15% and R&D spend > gross profit, return a
 * warning text block.
 *
 * @param {object} metrics - raw metrics from the /api/data endpoint
 * @returns {{ triggered: boolean, severity: string, title: string, text: string } | null}
 */
export function runAdoptionCheck(metrics: MetricsInput = {}): CheckResult | null {
  const rev = metrics.revenue_yoy // fraction, e.g. 0.12 = 12%
  const rd = metrics.research_development // absolute $
  const gp = metrics.gross_profit // absolute $

  // need revenue YoY to run any check
  if (rev == null) return null

  const lowGrowth = rev < 0.15
  const rdExceedsGP = rd != null && gp != null && Math.abs(rd) > Math.abs(gp)

  if (lowGrowth && rdExceedsGP) {
    const rdStr = fmtDollars(Math.abs(rd))
    const gpStr = fmtDollars(Math.abs(gp))
    const revStr = fmtPct(rev)

    return {
      triggered: true,
      severity: 'warning',
      title: 'High-Risk Science Project',
      text:
        `Massive R&D expenditure (${rdStr}) with minimal market adoption signals a high-risk science project profile. ` +
        `Gross profit of ${gpStr} is being outpaced by the R&D burn, confirming that the technology has not yet been commercially validated at scale. ` +
        `Revenue growth of ${revStr} YoY falls well short of the 15% threshold expected of companies justifying this level of experimental spend. ` +
        `Until the company demonstrates repeatable customer acquisition at margins that exceed R&D drag, the equity functions more as a venture bet than a durable compounder.`,
    }
  }

  // partial trigger: low growth without extreme R&D
  if (lowGrowth && rev >= 0) {
    return {
      triggered: false,
      severity: 'caution',
      title: 'Adoption Velocity Check',
      text:
        `Revenue growth of ${fmtPct(rev)} YoY sits below the 15% adoption velocity threshold. ` +
        `While R&D spending relative to gross profit does not yet trigger a terminal science-project flag, ` +
        `the deceleration in top-line momentum demands monitoring for further market saturation signals.`,
    }
  }

  if (rev < 0) {
    return {
      triggered: true,
      severity: 'danger',
      title: 'Negative Adoption Signal',
      text:
        `Revenue contracted ${fmtPct(Math.abs(rev))} YoY — an active demand destruction signal. ` +
        `This reversal is the most severe form of adoption failure, indicating the company is losing, not gaining, commercial ground.`,
    }
  }

  // growth is healthy (>= 15%), no flag
  return {
    triggered: false,
    severity: 'pass',
    title: 'Adoption Reality Check',
    text:
      `Revenue growth of ${fmtPct(rev)} YoY clears the 15% commercial adoption threshold. ` +
      `The business is demonstrating sufficient market penetration velocity to justify its current operating structure.`,
  }
}

// module B: terminal red flag sweep

/**
 * rule: cash runway = total cash / |negative FCF|; runway < 1.5 years is a
 * critical red flag (dilution risk).
 *
 * @param {object} metrics
 * @returns {{ triggered: boolean, severity: string, title: string, text: string, runway: number|null } | null}
 */
export function runTerminalRedFlagSweep(metrics: MetricsInput = {}): RedFlagResult | null {
  const fcf = metrics.fcf // absolute $, negative = burning cash
  const cash = metrics.total_cash // absolute $
  const debt = metrics.total_debt // absolute $

  if (fcf == null || cash == null) return null

  // only applies when FCF is negative (burning cash)
  if (fcf >= 0) {
    return {
      triggered: false,
      severity: 'pass',
      title: 'Terminal Red Flag Sweep',
      text:
        `Free cash flow is positive (${fmtDollars(fcf)}). No imminent liquidity crisis detected. ` +
        `The company is self-funding operations and does not require external capital raises to sustain current activities.`,
      runway: null,
    }
  }

  const absoluteFcfBurn = Math.abs(fcf)
  const runway = cash / absoluteFcfBurn // in years

  if (runway < 1.5) {
    const debtStr = debt != null ? fmtDollars(debt) : 'unknown'
    const cashStr = fmtDollars(cash)
    const burnStr = fmtDollars(absoluteFcfBurn)
    const runwayMo = Math.round(runway * 12)

    return {
      triggered: true,
      severity: 'danger',
      title: 'Terminal Red Flag: Cash Runway < 18 Months',
      text:
        `With ${cashStr} in cash and an annualised FCF burn of ${burnStr}, the company has approximately ` +
        `${runwayMo} months of operational runway before requiring external capital. ` +
        `This places the equity on imminent shareholder dilution watch. Management will be compelled to issue new equity, ` +
        `execute convertible debt raises, or pursue emergency credit facilities — all of which structurally impair existing shareholders. ` +
        `With ${debtStr} in existing debt obligations, the capital structure leaves virtually zero margin for operational missteps. ` +
        `Treat any position sizing here as high-conviction speculative exposure only.`,
      runway,
    }
  }

  // between 1.5 and 3 years, caution zone
  if (runway < 3) {
    return {
      triggered: false,
      severity: 'caution',
      title: 'Cash Runway: Caution Zone',
      text:
        `Cash runway of ${runway.toFixed(1)} years is above the critical 1.5-year threshold but warrants active monitoring. ` +
        `At the current FCF burn of ${fmtDollars(absoluteFcfBurn)} per year, the company will need to demonstrate a path to profitability ` +
        `or execute a capital raise within the next ${Math.round(runway * 12)} months to avoid a Terminal Red Flag status.`,
      runway,
    }
  }

  // comfortable runway
  return {
    triggered: false,
    severity: 'pass',
    title: 'Terminal Red Flag Sweep',
    text:
      `Cash runway of ${runway.toFixed(1)} years comfortably exceeds the 1.5-year critical threshold. ` +
      `Despite a current FCF deficit of ${fmtDollars(absoluteFcfBurn)} annually, the company retains sufficient liquidity ` +
      `to fund operations without forced dilutive capital raises in the near term.`,
    runway,
  }
}

function calculateSMA(values: number[], period: number): number | null {
  if (values.length < period) return null
  const slice = values.slice(-period)
  return slice.reduce((sum, v) => sum + v, 0) / period
}

/** wilder's RSI as a full series (not just latest) so callers can check for a threshold crossing; rsiSeries[k] corresponds to closes[period + k] */
function calculateRSISeries(closes: number[], period = 14): number[] {
  if (closes.length < period + 1) return []

  let gainSum = 0,
    lossSum = 0
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1]
    if (diff >= 0) gainSum += diff
    else lossSum -= diff
  }
  let avgGain = gainSum / period
  let avgLoss = lossSum / period

  const toRSI = (gain: number, loss: number) => (loss === 0 ? 100 : 100 - 100 / (1 + gain / loss))
  const series = [toRSI(avgGain, avgLoss)]

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1]
    const gain = diff > 0 ? diff : 0
    const loss = diff < 0 ? -diff : 0
    // wilder smoothing, same method the backend's fear & greed RSI uses
    avgGain = (avgGain * (period - 1) + gain) / period
    avgLoss = (avgLoss * (period - 1) + loss) / period
    series.push(toRSI(avgGain, avgLoss))
  }
  return series
}

// fetches technicals and returns each criterion + the final signal
export async function evaluateTechnicalSignal(ticker: string): Promise<TechnicalSignal> {
  const empty: TechnicalSignal = {
    available: false,
    asOf: null,
    rsiCrossedUp: false,
    aboveSMA50: false,
    volumeSpike: false,
    signal: false,
    rsi: null,
    sma50: null,
    currentPrice: null,
    avgVolume20: null,
    todayVolume: null,
  }
  try {
    const data = await api.technicals(ticker)
    // drop days with a missing close: a null would count as 0 in the averages
    const rows: { close: number; volume: number; date: string | null }[] = []
    ;(data?.closes ?? []).forEach((close, i) => {
      const volume = data?.volumes?.[i]
      if (typeof close === 'number' && Number.isFinite(close) && typeof volume === 'number') {
        rows.push({ close, volume, date: data?.dates?.[i] ?? null })
      }
    })
    const closes = rows.map((r) => r.close)
    const volumes = rows.map((r) => r.volume)

    // need 50 days for SMA-50, 21 days (20 + today) for volume avg
    if (closes.length < 50 || volumes.length < 21) return empty

    const rsiSeries = calculateRSISeries(closes, 14)
    if (rsiSeries.length < 4) return empty
    const lastFourRSI = rsiSeries.slice(-4) // 3 day-over-day transitions
    let rsiCrossedUp = false
    for (let i = 1; i < lastFourRSI.length; i++) {
      if (lastFourRSI[i - 1] < 30 && lastFourRSI[i] >= 30) {
        rsiCrossedUp = true
        break
      }
    }

    const sma50 = calculateSMA(closes, 50)
    const currentPrice = closes[closes.length - 1]
    const aboveSMA50 = sma50 != null && currentPrice > sma50

    const priorVolumes = volumes.slice(-21, -1) // 20 days before today
    const avgVolume20 =
      priorVolumes.length === 20 ? priorVolumes.reduce((sum, v) => sum + v, 0) / 20 : null
    const todayVolume = volumes[volumes.length - 1]
    const volumeSpike = avgVolume20 != null && todayVolume >= avgVolume20 * 1.1

    return {
      available: true,
      asOf: rows[rows.length - 1].date,
      rsiCrossedUp,
      aboveSMA50,
      volumeSpike,
      signal: rsiCrossedUp && aboveSMA50 && volumeSpike,
      rsi: rsiSeries[rsiSeries.length - 1],
      sma50,
      currentPrice,
      avgVolume20,
      todayVolume,
    }
  } catch (err) {
    console.error(`[TechnicalTriggerModule] evaluateTechnicalSignal failed for ${ticker}:`, err)
    return empty
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// module D: quant/academic composite models — Altman Z, Piotroski F, Beneish M
//
// Unlike modules A-C above, these are established third-party academic models
// with fixed published coefficients (Altman 1968, Piotroski 2000, Beneish
// 1999). Each function takes the raw *_inputs object returned by the backend
// (see backend/quant.py's _build_quant_model_inputs) and returns null if that
// object is null/incomplete — no partial calculations are ever surfaced.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Altman Z-Score — bankruptcy/distress risk, single period.
 * Z = 1.2A + 1.4B + 3.3C + 0.6D + 1.0E
 *   A = Working Capital / Total Assets
 *   B = Retained Earnings / Total Assets
 *   C = EBIT / Total Assets
 *   D = Market Cap / Total Liabilities
 *   E = Revenue / Total Assets
 * Zones: Z > 2.99 Safe · 1.81-2.99 Grey · Z < 1.81 Distress
 *
 * @param {object|null} inputs - altman_inputs from the backend
 */
export function calculateAltmanZScore(
  inputs: AltmanInputs | null | undefined,
): AltmanResult | null {
  if (!inputs) return null
  const {
    total_assets,
    total_liabilities,
    retained_earnings,
    working_capital,
    ebit,
    market_cap,
    total_revenue,
  } = inputs

  const required = [
    total_assets,
    total_liabilities,
    retained_earnings,
    working_capital,
    ebit,
    market_cap,
    total_revenue,
  ]
  if (required.some((v) => v == null) || total_assets === 0 || total_liabilities === 0) return null

  const A = working_capital / total_assets
  const B = retained_earnings / total_assets
  const C = ebit / total_assets
  const D = market_cap / total_liabilities
  const E = total_revenue / total_assets

  const z = 1.2 * A + 1.4 * B + 3.3 * C + 0.6 * D + 1.0 * E

  let zone: AltmanResult['zone'], label: string, color: string, text: string
  if (z > 2.99) {
    zone = 'safe'
    label = 'Safe Zone'
    color = '#16a34a'
    text = `A Z-Score of ${z.toFixed(2)} sits comfortably in the Safe Zone (above 2.99), indicating a low statistical probability of bankruptcy within the next two years based on Altman's original discriminant model.`
  } else if (z >= 1.81) {
    zone = 'grey'
    label = 'Grey Zone'
    color = '#ca8a04'
    text = `A Z-Score of ${z.toFixed(2)} falls in the Grey Zone (1.81–2.99) — neither clearly safe nor clearly distressed. The model recommends closer scrutiny of liquidity and leverage trends rather than a binary read.`
  } else {
    zone = 'distress'
    label = 'Distress Zone'
    color = '#dc2626'
    text = `A Z-Score of ${z.toFixed(2)} falls in the Distress Zone (below 1.81), the band Altman's model associates with meaningfully elevated bankruptcy risk over a two-year horizon.`
  }

  return {
    score: Math.round(z * 100) / 100,
    zone,
    label,
    color,
    text,
    components: {
      workingCapitalToAssets: A,
      retainedEarningsToAssets: B,
      ebitToAssets: C,
      marketCapToLiabilities: D,
      salesToAssets: E,
    },
  }
}

/**
 * Piotroski F-Score — 9-point fundamental-strength checklist, current vs
 * prior period. 1 point per passed test, summed 0-9.
 *
 * @param {object|null} inputs - piotroski_inputs from the backend
 */
export function calculatePiotroskiFScore(
  inputs: PiotroskiInputs | null | undefined,
): PiotroskiResult | null {
  if (!inputs) return null
  const {
    net_income,
    net_income_prior,
    total_assets,
    total_assets_prior,
    operating_cash_flow,
    long_term_debt,
    long_term_debt_prior,
    current_assets,
    current_assets_prior,
    current_liabilities,
    current_liabilities_prior,
    shares_outstanding,
    shares_outstanding_prior,
    gross_margin,
    gross_margin_prior,
    asset_turnover,
    asset_turnover_prior,
  } = inputs

  const required = [
    net_income,
    net_income_prior,
    total_assets,
    total_assets_prior,
    operating_cash_flow,
    long_term_debt,
    long_term_debt_prior,
    current_assets,
    current_assets_prior,
    current_liabilities,
    current_liabilities_prior,
    shares_outstanding,
    shares_outstanding_prior,
    gross_margin,
    gross_margin_prior,
    asset_turnover,
    asset_turnover_prior,
  ]
  if (required.some((v) => v == null) || total_assets === 0 || total_assets_prior === 0) return null
  if (current_liabilities === 0 || current_liabilities_prior === 0) return null

  // Piotroski (2000) scales ROA by beginning-of-year assets and leverage by
  // average assets. That needs a third balance sheet for the prior year; when
  // yfinance doesn't have one, use year-end assets for both years so the
  // year-over-year comparisons still compare like with like.
  const ta2 = inputs.total_assets_prior2
  const hasBeginning = ta2 != null && ta2 !== 0
  const roa = hasBeginning ? net_income / total_assets_prior : net_income / total_assets
  const roaPrior = hasBeginning ? net_income_prior / ta2 : net_income_prior / total_assets_prior
  const ltdRatio = hasBeginning
    ? long_term_debt / ((total_assets + total_assets_prior) / 2)
    : long_term_debt / total_assets
  const ltdRatioPrior = hasBeginning
    ? long_term_debt_prior / ((total_assets_prior + ta2) / 2)
    : long_term_debt_prior / total_assets_prior
  // no long-term debt in either year: leverage didn't rise, so the test passes
  const debtFree = long_term_debt === 0 && long_term_debt_prior === 0
  const currentRatio = current_assets / current_liabilities
  const currentRatioPrior = current_assets_prior / current_liabilities_prior

  const tests = [
    { key: 'positive_roa', label: 'Positive Return on Assets', pass: roa > 0 },
    { key: 'positive_ocf', label: 'Positive Operating Cash Flow', pass: operating_cash_flow > 0 },
    { key: 'roa_improving', label: 'ROA Improving Year-over-Year', pass: roa > roaPrior },
    {
      key: 'quality_earnings',
      label: 'Operating Cash Flow Exceeds Net Income',
      pass: operating_cash_flow > net_income,
    },
    {
      key: 'leverage_down',
      label: 'Long-Term Debt Ratio Decreasing',
      pass: debtFree || ltdRatio < ltdRatioPrior,
    },
    {
      key: 'liquidity_up',
      label: 'Current Ratio Improving',
      pass: currentRatio > currentRatioPrior,
    },
    {
      key: 'no_dilution',
      label: 'No New Share Issuance',
      pass: shares_outstanding <= shares_outstanding_prior,
    },
    {
      key: 'margin_improving',
      label: 'Gross Margin Improving',
      pass: gross_margin > gross_margin_prior,
    },
    {
      key: 'turnover_improving',
      label: 'Asset Turnover Improving',
      pass: asset_turnover > asset_turnover_prior,
    },
  ]

  const score = tests.filter((t) => t.pass).length

  let tier, color, text
  if (score >= 8) {
    tier = 'Strong'
    color = '#16a34a'
    text = `An F-Score of ${score}/9 places the company in Piotroski's strongest fundamental tier — the majority of profitability, leverage, liquidity, and efficiency signals improved year-over-year.`
  } else if (score >= 6) {
    tier = 'Above Average'
    color = '#22c55e'
    text = `An F-Score of ${score}/9 is above average — most fundamental signals moved in a favorable direction over the past year.`
  } else if (score >= 4) {
    tier = 'Average'
    color = '#ca8a04'
    text = `An F-Score of ${score}/9 is middling — roughly half of the underlying fundamental tests passed, with no dominant trend either direction.`
  } else if (score >= 3) {
    tier = 'Below Average'
    color = '#ea580c'
    text = `An F-Score of ${score}/9 is below average — most of the year-over-year fundamental checks failed, a pattern historically associated with underperformance.`
  } else {
    tier = 'Weak'
    color = '#dc2626'
    text = `An F-Score of ${score}/9 sits in Piotroski's weakest tier — nearly every profitability, leverage, liquidity, and efficiency signal deteriorated year-over-year.`
  }

  return { score, tier, color, text, tests }
}

/**
 * Beneish M-Score — 8-variable earnings-manipulation probability model,
 * current vs prior period.
 * M = -4.84 + 0.92·DSRI + 0.528·GMI + 0.404·AQI + 0.892·SGI
 *     + 0.115·DEPI - 0.172·SGAI + 4.679·TATA - 0.327·LVGI
 * M > -1.78: statistically flagged as likely manipulator.
 * M <= -1.78: unlikely.
 *
 * @param {object|null} inputs - beneish_inputs from the backend
 */
export function calculateBeneishMScore(
  inputs: BeneishInputs | null | undefined,
): BeneishResult | null {
  if (!inputs) return null
  const {
    net_receivables,
    net_receivables_prior,
    sales,
    sales_prior,
    cogs,
    cogs_prior,
    current_assets,
    current_assets_prior,
    ppe,
    ppe_prior,
    depreciation,
    depreciation_prior,
    sga_expense,
    sga_expense_prior,
    total_assets,
    total_assets_prior,
    current_liabilities,
    current_liabilities_prior,
    long_term_debt,
    long_term_debt_prior,
    net_income,
    cash_flow_from_ops,
  } = inputs

  const required = [
    net_receivables,
    net_receivables_prior,
    sales,
    sales_prior,
    cogs,
    cogs_prior,
    current_assets,
    current_assets_prior,
    ppe,
    ppe_prior,
    depreciation,
    depreciation_prior,
    sga_expense,
    sga_expense_prior,
    total_assets,
    total_assets_prior,
    current_liabilities,
    current_liabilities_prior,
    long_term_debt,
    long_term_debt_prior,
    net_income,
    cash_flow_from_ops,
  ]
  if (required.some((v) => v == null)) return null
  if (sales === 0 || sales_prior === 0 || total_assets === 0 || total_assets_prior === 0)
    return null

  // DSRI — Days Sales in Receivables Index: rising receivables relative to
  // sales can indicate revenue manipulation via channel stuffing.
  const dsri = net_receivables / sales / (net_receivables_prior / sales_prior)

  // GMI — Gross Margin Index: deteriorating margins (GMI > 1) create pressure
  // to manipulate.
  const gm0 = (sales - cogs) / sales
  const gm1 = (sales_prior - cogs_prior) / sales_prior
  if (gm0 === 0) return null
  const gmi = gm1 / gm0

  // AQI — Asset Quality Index: rising non-current, non-PP&E "soft" assets
  // relative to total assets. Beneish (1999): 1 - (CA + net PP&E) / TA.
  // (Short-term investments are already inside current assets, so adding
  // them again, as this used to, double-counted them.)
  const aq0 = 1 - (current_assets + ppe) / total_assets
  const aq1 = 1 - (current_assets_prior + ppe_prior) / total_assets_prior
  if (aq1 === 0) return null
  const aqi = aq0 / aq1

  // SGI — Sales Growth Index: high growth firms face more pressure to
  // maintain the appearance of continued growth.
  const sgi = sales / sales_prior

  // DEPI — Depreciation Index: a slowing depreciation rate can indicate
  // useful lives being stretched to inflate earnings.
  const depRate0 = depreciation / (depreciation + ppe)
  const depRate1 = depreciation_prior / (depreciation_prior + ppe_prior)
  if (depRate0 === 0) return null
  const depi = depRate1 / depRate0

  // SGAI — SG&A Expense Index: disproportionate SG&A growth relative to
  // sales is associated with deteriorating prospects and manipulation risk.
  const sgai = sga_expense / sales / (sga_expense_prior / sales_prior)

  // TATA — Total Accruals to Total Assets: the core accrual-quality measure —
  // large positive accruals (earnings well above operating cash flow) are the
  // single strongest predictor in the model.
  const tata = (net_income - cash_flow_from_ops) / total_assets

  // LVGI — Leverage Index: rising leverage creates covenant pressure that can
  // motivate manipulation. Beneish: (current liabilities + long-term debt) / TA.
  const lvg0 = (current_liabilities + long_term_debt) / total_assets
  const lvg1 = (current_liabilities_prior + long_term_debt_prior) / total_assets_prior
  if (lvg1 === 0) return null
  const lvgi = lvg0 / lvg1

  const m =
    -4.84 +
    0.92 * dsri +
    0.528 * gmi +
    0.404 * aqi +
    0.892 * sgi +
    0.115 * depi -
    0.172 * sgai +
    4.679 * tata -
    0.327 * lvgi

  const flagged = m > -1.78

  const text = flagged
    ? `An M-Score of ${m.toFixed(2)} is above the -1.78 threshold Beneish's model uses to flag a statistically elevated probability of earnings manipulation. This is a screening signal based on accrual and growth patterns, not proof of wrongdoing — verify against the underlying accrual (TATA) and receivables (DSRI) components before drawing conclusions.`
    : `An M-Score of ${m.toFixed(2)} is below the -1.78 threshold, indicating no elevated statistical signal of earnings manipulation under Beneish's model.`

  return {
    score: Math.round(m * 100) / 100,
    flagged,
    label: flagged ? 'Manipulation Risk Flagged' : 'No Manipulation Signal',
    color: flagged ? '#dc2626' : '#16a34a',
    text,
    components: { dsri, gmi, aqi, sgi, depi, sgai, tata, lvgi },
  }
}
