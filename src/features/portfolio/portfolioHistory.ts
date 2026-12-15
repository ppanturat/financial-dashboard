/**
 * portfolioHistory.ts — portfolio value over time for the growth chart.
 *
 * The app stores each holding's share count and average cost, not dated
 * trades, so the chart shows what today's holdings were worth at each past
 * close (the same view most brokers call "current holdings performance").
 */
import type { HistoryPoint, HistoryRange } from '../../types/api'

export interface SeriesHolding {
  ticker: string
  amount: number
  /** price used when Yahoo has no history for the ticker (live or buy price) */
  fallbackPrice: number
}

export interface ValuePoint {
  t: string
  label: string
  value: number
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** axis label for a timestamp, in the market's own clock (the ISO offset) */
export function labelFor(iso: string, range: HistoryRange): string {
  // read the wall-clock parts straight from the ISO string so labels show
  // New York time whatever the viewer's time zone is
  const [date, time = ''] = iso.split('T')
  const [y, m, d] = date.split('-').map(Number)
  const hhmm = time.slice(0, 5)
  if (range === '1D') return hhmm
  if (range === '1W') return `${m}/${d} ${hhmm}`
  if (range === '1Y') return `${MONTHS[m - 1]} '${String(y).slice(2)}`
  return `${m}/${d}`
}

/**
 * Sums amount × close across holdings at every timestamp any ticker traded.
 * A ticker without a close at some timestamp carries its last close forward.
 * The series starts once every ticker with history has a first close, so an
 * early point never leaves a holding out.
 */
export function buildPortfolioSeries(
  holdings: SeriesHolding[],
  history: Record<string, HistoryPoint[]> | null | undefined,
  range: HistoryRange,
): ValuePoint[] {
  const held = holdings.filter((h) => h.amount > 0)
  if (!held.length || !history) return []

  const series = held.map((h) => {
    const points = history[h.ticker.toUpperCase()] ?? []
    return { h, points: [...points].sort((a, b) => Date.parse(a.t) - Date.parse(b.t)) }
  })
  const withHistory = series.filter((s) => s.points.length > 0)
  if (!withHistory.length) return []

  const start = Math.max(...withHistory.map((s) => Date.parse(s.points[0].t)))
  const stamps = new Map<number, string>()
  for (const s of withHistory)
    for (const p of s.points) {
      const ms = Date.parse(p.t)
      if (ms >= start && !stamps.has(ms)) stamps.set(ms, p.t)
    }
  const times = [...stamps.keys()].sort((a, b) => a - b)

  const cursor = series.map(() => 0)
  const last: (number | null)[] = series.map(() => null)
  return times.map((ms) => {
    let value = 0
    series.forEach((s, i) => {
      if (!s.points.length) {
        value += s.h.amount * s.h.fallbackPrice
        return
      }
      while (cursor[i] < s.points.length && Date.parse(s.points[cursor[i]].t) <= ms) {
        last[i] = s.points[cursor[i]].c
        cursor[i]++
      }
      value += s.h.amount * (last[i] ?? s.points[0].c)
    })
    const t = stamps.get(ms)!
    return { t, label: labelFor(t, range), value: Math.round(value * 100) / 100 }
  })
}

/**
 * Average cost after a trade, and the profit locked in by a sale.
 * Buys blend into the average cost; sells keep it, and realise
 * (sell price − average cost) × shares sold.
 */
export function applyTrade(
  shares: number,
  avgCost: number,
  side: 'buy' | 'sell',
  tradeShares: number,
  tradePrice: number,
): { shares: number; avgCost: number; realized: number } {
  if (side === 'buy') {
    const total = shares + tradeShares
    return {
      shares: total,
      avgCost: total > 0 ? (shares * avgCost + tradeShares * tradePrice) / total : 0,
      realized: 0,
    }
  }
  return {
    shares: shares - tradeShares,
    avgCost,
    realized: (tradePrice - avgCost) * tradeShares,
  }
}
