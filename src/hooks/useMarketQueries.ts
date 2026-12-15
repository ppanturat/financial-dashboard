import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

export const marketKeys = {
  stockNews: (ticker: string) => ['stockNews', ticker] as const,
  valuation: (ticker: string) => ['valuation', ticker] as const,
  macro: ['macro'] as const,
}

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
