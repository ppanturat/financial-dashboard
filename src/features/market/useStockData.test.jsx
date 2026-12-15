// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../../lib/api', () => ({
  api: { stockData: vi.fn(), etfHoldings: vi.fn() },
}))

import { api } from '../../lib/api'
import { useStockData } from './useStockData'

const equity = (prices, extra = {}) => ({
  quoteType: 'EQUITY',
  sector: 'tech',
  chart: prices.map((price, i) => ({ timestamp: `2026-01-0${i + 1}`, price })),
  metrics: { total_cash: 50, fcf: -100, forward_pe: 20 },
  description: 'Makes widgets. Read more',
  altman_inputs: { total_assets: 1 },
  piotroski_inputs: null,
  beneish_inputs: null,
  ...extra,
})

function setup(initial) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(({ ticker, timeframe }) => useStockData(ticker, timeframe), {
    wrapper,
    initialProps: initial,
  })
}

describe('useStockData', () => {
  beforeEach(() => {
    api.stockData.mockReset()
    api.etfHoldings.mockReset()
  })

  it('returns empty state and fetches nothing without a ticker', () => {
    const { result } = setup({ ticker: null, timeframe: '1M' })
    expect(api.stockData).not.toHaveBeenCalled()
    expect(result.current.chartData).toEqual([])
    expect(result.current.metrics).toBeNull()
    expect(result.current.quoteType).toBe('EQUITY')
    expect(result.current.loadingData).toBe(false)
    expect(result.current.priceChange).toBeNull()
  })

  it('loads an equity and derives price, change, colour and cash runway', async () => {
    api.stockData.mockResolvedValue(equity([100, 110]))
    const { result } = setup({ ticker: 'AAA', timeframe: '1M' })

    expect(result.current.loadingData).toBe(true)
    await waitFor(() => expect(result.current.loadingData).toBe(false))

    expect(api.stockData).toHaveBeenCalledWith('AAA', '1M', expect.anything())
    expect(result.current.currentPrice).toBe(110)
    expect(result.current.priceChange).toBeCloseTo(10)
    expect(result.current.graphColor).toBe('#16a34a')
    expect(result.current.metrics).toMatchObject({ forward_pe: 20, cash_runway: 0.5 })
    expect(result.current.description).toBe('Makes widgets.')
    expect(result.current.altmanInputs).toEqual({ total_assets: 1 })
    expect(result.current.etfHoldings).toBeNull()
    await waitFor(() => expect(result.current.loadingExtra).toBe(false))
    expect(api.etfHoldings).not.toHaveBeenCalled()
  })

  it('keeps metrics and shows no loading state when only the timeframe changes', async () => {
    api.stockData.mockResolvedValueOnce(equity([100, 110]))
    const { result, rerender } = setup({ ticker: 'AAA', timeframe: '1M' })
    await waitFor(() => expect(result.current.loadingData).toBe(false))

    let resolve
    api.stockData.mockReturnValueOnce(new Promise((r) => (resolve = r)))
    rerender({ ticker: 'AAA', timeframe: '1Y' })

    expect(result.current.loadingData).toBe(false)
    expect(result.current.metrics).not.toBeNull()
    expect(result.current.chartData).toHaveLength(2)

    await act(async () => resolve(equity([120, 90, 60])))
    await waitFor(() => expect(result.current.chartData).toHaveLength(3))
    expect(result.current.currentPrice).toBe(60)
    expect(result.current.graphColor).toBe('#dc2626')
    expect(result.current.metrics).toMatchObject({ forward_pe: 20 })
  })

  it('loads ETF holdings after the main data', async () => {
    api.stockData.mockResolvedValue({ ...equity([10, 11]), quoteType: 'ETF', metrics: null })
    api.etfHoldings.mockResolvedValue([{ ticker: 'X', weight: 0.1, name: 'X' }])
    const { result } = setup({ ticker: 'VOO', timeframe: '1M' })

    await waitFor(() => expect(result.current.loadingExtra).toBe(false))
    expect(result.current.quoteType).toBe('ETF')
    expect(result.current.metrics).toBeNull()
    expect(result.current.etfHoldings).toEqual([{ ticker: 'X', weight: 0.1, name: 'X' }])
  })

  it('falls back to an empty holdings list when holdings fail', async () => {
    api.stockData.mockResolvedValue({ ...equity([10, 11]), quoteType: 'ETF', metrics: null })
    api.etfHoldings.mockRejectedValue(new Error('down'))
    const { result } = setup({ ticker: 'VOO', timeframe: '1M' })

    await waitFor(() => expect(result.current.loadingExtra).toBe(false))
    expect(result.current.etfHoldings).toEqual([])
  })

  it('shows an error description when a new ticker fails to load', async () => {
    api.stockData.mockRejectedValue(new Error('API 500'))
    const { result } = setup({ ticker: 'BAD', timeframe: '1M' })

    await waitFor(() => expect(result.current.loadingData).toBe(false))
    expect(result.current.description).toBe('Failed to fetch data.')
    expect(result.current.metrics).toBeNull()
    expect(result.current.loadingExtra).toBe(false)
  })

  it('resets per-ticker state when switching tickers', async () => {
    api.stockData.mockResolvedValueOnce(equity([100, 110]))
    const { result, rerender } = setup({ ticker: 'AAA', timeframe: '1M' })
    await waitFor(() => expect(result.current.loadingData).toBe(false))

    api.stockData.mockReturnValueOnce(new Promise(() => {}))
    rerender({ ticker: 'BBB', timeframe: '1M' })

    await waitFor(() => expect(result.current.loadingData).toBe(true))
    expect(result.current.metrics).toBeNull()
    expect(result.current.currentPrice).toBeNull()
    expect(result.current.description).toBe('')
    expect(result.current.altmanInputs).toBeNull()
  })
})
