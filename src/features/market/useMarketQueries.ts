import { queryOptions, useQuery } from '@tanstack/react-query'
import { api } from '../../lib/api'
import type { HistoryRange } from '../../types/api'

export const marketKeys = {
  stockNews: (ticker: string) => ['stockNews', ticker] as const,
  valuation: (ticker: string) => ['valuation', ticker] as const,
  macro: ['macro'] as const,
  bulkPrices: (tickers: string) => ['bulkPrices', tickers] as const,
  history: (tickers: string, range: HistoryRange) => ['history', tickers, range] as const,
}

/** latest prices for a comma-separated ticker list, shared by every portfolio view */
export const bulkPricesQuery = (tickers: string) =>
  queryOptions({
    queryKey: marketKeys.bulkPrices(tickers),
    queryFn: ({ signal }) => api.bulkPrices(tickers, signal),
  })

export function useStockNews(ticker: string | null | undefined) {
  return useQuery({
    queryKey: marketKeys.stockNews(ticker ?? ''),
    queryFn: ({ signal }) => api.stockNews(ticker!, signal),
    enabled: !!ticker,
  })
}

export function useValuation(ticker: string | null | undefined) {
  return useQuery({
    queryKey: marketKeys.valuation(ticker ?? ''),
    queryFn: ({ signal }) => api.valuation(ticker!, signal),
    enabled: !!ticker,
  })
}

export function useMacro() {
  return useQuery({
    queryKey: marketKeys.macro,
    queryFn: ({ signal }) => api.macro(signal),
  })
}

/** closing prices per ticker for the portfolio growth chart */
export function usePriceHistory(tickers: string, range: HistoryRange) {
  return useQuery({
    queryKey: marketKeys.history(tickers, range),
    queryFn: ({ signal }) => api.history(tickers, range, signal),
    enabled: !!tickers,
  })
}
