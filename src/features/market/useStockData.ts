import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { cleanDescription, deriveCashRunway, type CashRunway } from '../../lib/formatters'
import type { Metrics, StockData, Timeframe } from '../../types/api'

export type StockMetrics = Metrics & { cash_runway: CashRunway | null }

export const stockKeys = {
  data: (ticker: string, timeframe: Timeframe) => ['stock', ticker, timeframe] as const,
  etfHoldings: (ticker: string) => ['etfHoldings', ticker] as const,
}

export function useStockData(ticker: string | null | undefined, timeframe: Timeframe) {
  const stock = useQuery({
    queryKey: stockKeys.data(ticker ?? '', timeframe),
    queryFn: ({ signal }) => api.stockData(ticker!, timeframe, signal),
    enabled: !!ticker,
    // switching timeframe on the same ticker keeps the current data on screen
    // (no loading state) until the new chart arrives; a new ticker starts empty
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === ticker ? prev : undefined),
  })

  const data: StockData | undefined = stock.data
  const isEtf = data?.quoteType === 'ETF'

  const holdings = useQuery({
    queryKey: stockKeys.etfHoldings(ticker ?? ''),
    queryFn: ({ signal }) => api.etfHoldings(ticker!, signal),
    enabled: !!ticker && isEtf,
  })

  const loadingData = !!ticker && stock.isPending && !stock.isError
  const loadingExtra = loadingData || (isEtf && holdings.isPending && !holdings.isError)

  const chartData = data?.chart ?? []
  const rawMetrics = data?.metrics ?? null
  const metrics = useMemo<StockMetrics | null>(
    () => (rawMetrics ? { ...rawMetrics, cash_runway: deriveCashRunway(rawMetrics) } : null),
    [rawMetrics],
  )

  const first = chartData[0]
  const last = chartData[chartData.length - 1]
  const isUp = chartData.length > 1 && last.price >= first.price

  return {
    chartData,
    currentPrice: last?.price ?? null,
    quoteType: data?.quoteType ?? 'EQUITY',
    metrics,
    description:
      stock.isError && !data ? 'Failed to fetch data.' : cleanDescription(data?.description ?? ''),
    etfHoldings: isEtf ? (holdings.data ?? (holdings.isError ? [] : null)) : null,
    loadingData,
    loadingExtra,
    altmanInputs: data?.altman_inputs ?? null,
    piotroskiInputs: data?.piotroski_inputs ?? null,
    beneishInputs: data?.beneish_inputs ?? null,
    graphColor: isUp ? '#16a34a' : '#dc2626',
    priceChange: chartData.length > 1 ? ((last.price - first.price) / first.price) * 100 : null,
  }
}
