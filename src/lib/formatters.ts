import type { Metrics } from '../types/api'

export type FmtType = 'pct' | 'raw' | 'runway' | 'curr' | (string & {})
export type CashRunway = number | 'SELF_FUNDING'

export const fmt = (num: number | 'SELF_FUNDING' | null | undefined, type?: FmtType): string => {
  if (num == null) return 'N/A'
  // callers only pass 'SELF_FUNDING' together with type 'runway'
  const n = num as number
  if (type === 'pct') return `${(n * 100).toFixed(1)}%`
  if (type === 'raw') return n >= 999 ? '∞' : n.toFixed(2)
  if (type === 'runway') {
    // num is either the string 'SELF_FUNDING' or a runway length in years
    // (see deriveCashRunway below, which computes it the same way
    // runTerminalRedFlagSweep does internally: total_cash / |fcf|)
    if (num === 'SELF_FUNDING') return 'Self-funding'
    const months = num * 12
    return months < 24 ? `${months.toFixed(1)} months` : `${num.toFixed(1)} years`
  }
  if (type === 'curr') {
    const abs = Math.abs(n)
    const sign = n < 0 ? '-' : ''
    if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`
    if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`
    return `${sign}$${abs.toLocaleString()}`
  }
  return String(num)
}

export const getMetricColor = (
  val: number | 'SELF_FUNDING' | null | undefined,
  type: string,
): string => {
  if (val == null) return ''
  // callers only pass 'SELF_FUNDING' together with type 'runway'
  const n = val as number
  if (type === 'warChest') return n < 0.5 ? 'red' : n < 1.0 ? 'yellow' : 'green'
  if (type === 'fcf' || type === 'margin') return n > 0 ? 'green' : 'red'
  if (type === 'pe') return n > 40 ? 'red' : n < 15 ? 'green' : ''
  // each of these follows the scale text on its tile (src/lib/constants.js)
  if (type === 'leverage')
    return n < 0 ? '' : n > 3 ? 'red' : n > 1.5 ? 'yellow' : n < 0.5 ? 'green' : ''
  if (type === 'currentRatio') return n < 1 ? 'red' : n < 1.5 ? 'yellow' : 'green'
  if (type === 'ps') return n > 20 ? 'red' : n < 2 ? 'green' : ''
  if (type === 'shortRatio') return n > 10 ? 'red' : ''
  if (type === 'insider') return n >= 0.05 ? 'green' : ''
  if (type === 'runway') {
    // same 1.5yr / 3yr thresholds runTerminalRedFlagSweep uses for
    // danger/caution/pass, expressed here in years to match the raw value
    if (val === 'SELF_FUNDING') return 'green'
    return val < 1.5 ? 'red' : val < 3 ? 'yellow' : 'green'
  }
  return ''
}

/**
 * Derives the Cash Runway metric (in years, or the sentinel 'SELF_FUNDING')
 * from the raw metrics payload, the same way runTerminalRedFlagSweep does
 * internally in assessmentEngine.js — surfaced here as its own visible tile
 * rather than only appearing inside that card's prose. Returns null when
 * there isn't enough data to compute it.
 */
export function deriveCashRunway(
  metrics: Pick<Metrics, 'total_cash' | 'fcf'> | null | undefined,
): CashRunway | null {
  if (!metrics) return null
  const { total_cash, fcf } = metrics
  if (total_cash == null || fcf == null) return null
  if (fcf >= 0) return 'SELF_FUNDING'
  return total_cash / Math.abs(fcf) // years
}

export const formatXAxis = (tickItem: string | number, timeframe: string): string => {
  if (!tickItem) return ''
  const d = new Date(tickItem)
  if (timeframe === 'ALL') return String(d.getFullYear())
  return timeframe === '1Y'
    ? d.toLocaleString('en-US', { month: 'short', year: '2-digit' })
    : `${d.getMonth() + 1}/${d.getDate()}`
}

export const formatTooltipLabel = (label: string | number): string => {
  if (!label) return ''
  return new Date(label).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export const cleanDescription = (raw = ''): string => {
  // strip everything from the first ellipsis or truncation marker onward
  const s = raw.split('...')[0].split('\u2026')[0].split('Read more')[0].split('&#8230;')[0].trim()

  // cut at the last clean sentence boundary — never leave a dangling fragment
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf('!'), s.lastIndexOf('?'))
  return last !== -1 ? s.substring(0, last + 1).trim() : s
}

// live USD->THB rate, used by the USD/THB currency toggle on portfolio-shaped views
export async function fetchThbRate(): Promise<number> {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD')
    const data = await res.json()
    return data.rates?.THB ?? 34.5
  } catch {
    return 34.5
  }
}

// formats a dollar amount in either USD or THB
export function fmtCurrency(
  val: number | string | null | undefined,
  currency: string,
  thbRate: number,
): string {
  const num = parseFloat(String(val)) || 0
  if (currency === 'THB') {
    return (
      '฿' +
      (num * thbRate).toLocaleString('th-TH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    )
  }
  return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
