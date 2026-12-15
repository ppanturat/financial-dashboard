/**
 * api.ts — centralised API client. all requests go through the single
 * `get()` helper; BASE auto-switches between local dev and production.
 */

import type {
  EtfHolding,
  Financials,
  HistoryPoint,
  HistoryRange,
  Macro,
  NewsItem,
  SearchQuote,
  StockData,
  Technicals,
  Timeframe,
  Valuation,
} from '../types/api'

const BASE = window.location.hostname === 'localhost' ? 'http://localhost:8000/api' : '/api'

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { signal })
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`)
  return res.json() as Promise<T>
}

export const api = {
  // ── Market data ──────────────────────────────────────────────────────────
  search: (query: string, signal?: AbortSignal) =>
    get<{ results: SearchQuote[] }>(`/search/${encodeURIComponent(query)}`, signal),
  stockData: (ticker: string, timeframe: Timeframe, signal?: AbortSignal) =>
    get<StockData>(`/data/${ticker}?timeframe=${timeframe}`, signal),
  etfHoldings: (ticker: string, signal?: AbortSignal) =>
    get<EtfHolding[]>(`/etf-holdings/${ticker}`, signal),
  dividends: (tickers: string, signal?: AbortSignal) =>
    get<Record<string, { dps: number; yield: number }>>(
      `/dividends?tickers=${encodeURIComponent(tickers)}`,
      signal,
    ),
  bulkPrices: (tickers: string, signal?: AbortSignal) =>
    get<Record<string, number>>(`/bulk_prices?tickers=${encodeURIComponent(tickers)}`, signal),
  bulkSectors: (tickers: string, signal?: AbortSignal) =>
    get<Record<string, { quoteType: string; sector: string | null }>>(
      `/bulk_sectors?tickers=${encodeURIComponent(tickers)}`,
      signal,
    ),
  earnings: (tickers: string, signal?: AbortSignal) =>
    get<Record<string, { date: string | null }>>(
      `/earnings?tickers=${encodeURIComponent(tickers)}`,
      signal,
    ),
  history: (tickers: string, range: HistoryRange, signal?: AbortSignal) =>
    get<Record<string, HistoryPoint[]>>(
      `/history?tickers=${encodeURIComponent(tickers)}&range=${range}`,
      signal,
    ),
  financials: (ticker: string, signal?: AbortSignal) =>
    get<Financials>(`/financials/${ticker}`, signal),
  valuation: (ticker: string, signal?: AbortSignal) =>
    get<Valuation>(`/valuation/${ticker}`, signal),
  technicals: (ticker: string, signal?: AbortSignal) =>
    get<Technicals>(`/technicals/${ticker}`, signal),

  // ── News ─────────────────────────────────────────────────────────────────
  stockNews: (ticker: string, signal?: AbortSignal) =>
    get<{ ticker: string; news: NewsItem[]; error?: string }>(`/news/${ticker}`, signal),
  marketNews: (signal?: AbortSignal) => get<{ news: NewsItem[] }>('/market-news', signal),

  // ── Macro / Fear & Greed ─────────────────────────────────────────────────
  macro: (signal?: AbortSignal) => get<Macro>('/macro', signal),
}
