import { queryOptions, useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

export const marketKeys = {
  stockNews: (ticker: string) => ['stockNews', ticker] as const,
  valuation: (ticker: string) => ['valuation', ticker] as const,
  macro: ['macro'] as const,
  bulkPrices: (tickers: string) => ['bulkPrices', tickers] as const,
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
