// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { makeQueryWrapper } from '../../test/queryWrapper'

// in-memory stand-in for the Supabase query builder: every chain resolves to
// the rows of its table, filtered by the .eq() calls made on it
const db = vi.hoisted(() => ({ tables: {}, writes: [] }))
vi.mock('../../lib/supabaseClient', () => {
  const builder = (table) => {
    const filters = []
    const run = () => ({
      data: (db.tables[table] ?? []).filter((r) => filters.every(([k, v]) => r[k] === v)),
      error: null,
    })
    const q = {
      select: () => q,
      eq: (k, v) => (filters.push([k, v]), q),
      order: () => q,
      insert: (rows) => {
        db.writes.push(['insert', table, rows])
        db.tables[table] = [
          ...(db.tables[table] ?? []),
          ...rows.map((r, i) => ({ id: `new${i}`, ...r })),
        ]
        return q
      },
      delete: () => {
        db.writes.push(['delete', table])
        return {
          eq: (k, v) => {
            db.tables[table] = db.tables[table].filter((r) => r[k] !== v)
            return Promise.resolve({ error: null })
          },
        }
      },
      then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
    }
    return q
  }
  return { supabase: { from: builder } }
})

import { usePortfolio } from './usePortfolio'

const session = { user: { id: 'u1' } }
const respond = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) })

function seed() {
  db.writes = []
  db.tables = {
    portfolio_folders: [
      { id: 'p1', user_id: 'u1', name: 'Main' },
      { id: 'p2', user_id: 'u1', name: 'Empty' },
    ],
    portfolio_holdings: [
      { id: 'h1', user_id: 'u1', folder_id: 'p1', ticker: 'AAPL', amount: 1, buy_price: 100 },
      { id: 'h2', user_id: 'u1', folder_id: 'p1', ticker: 'NVDA', amount: 2, buy_price: 50 },
      { id: 'h3', user_id: 'u1', folder_id: 'p1', ticker: 'AAPL', amount: 3, buy_price: 90 },
    ],
  }
}

const setup = () => renderHook(() => usePortfolio(session), { wrapper: makeQueryWrapper() })

describe('usePortfolio live prices', () => {
  beforeEach(() => {
    seed()
    vi.stubGlobal('fetch', vi.fn())
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('loads the first portfolio and one price request for its unique tickers', async () => {
    fetch.mockReturnValue(respond({ AAPL: 200, NVDA: 120 }))
    const { result } = setup()
    await waitFor(() => expect(result.current.livePrices).toEqual({ AAPL: 200, NVDA: 120 }))
    expect(result.current.activePortfolioId).toBe('p1')
    expect(result.current.holdings).toHaveLength(3)
    expect(result.current.loadingHoldings).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(decodeURIComponent(fetch.mock.calls[0][0])).toMatch(/\/bulk_prices\?tickers=AAPL,NVDA$/)
  })

  it('keeps loading until the prices arrive', async () => {
    let release
    fetch.mockReturnValue(new Promise((r) => (release = r)))
    const { result } = setup()
    await waitFor(() => expect(result.current.holdings).toHaveLength(3))
    expect(result.current.loadingHoldings).toBe(true)
    await act(async () => release({ ok: true, json: () => Promise.resolve({ AAPL: 1 }) }))
    await waitFor(() => expect(result.current.loadingHoldings).toBe(false))
    expect(result.current.livePrices).toEqual({ AAPL: 1 })
  })

  it('shows the holdings without prices when the price request fails', async () => {
    fetch.mockRejectedValue(new Error('offline'))
    const { result } = setup()
    await waitFor(() => expect(result.current.holdings).toHaveLength(3))
    await waitFor(() => expect(result.current.loadingHoldings).toBe(false))
    expect(result.current.livePrices).toEqual({})
    expect(console.error).toHaveBeenCalled()
  })

  it('does not ask for prices for an empty portfolio and keeps the last prices', async () => {
    fetch.mockReturnValue(respond({ AAPL: 200, NVDA: 120 }))
    const { result } = setup()
    await waitFor(() => expect(result.current.livePrices.AAPL).toBe(200))
    act(() => result.current.setActivePortfolioId('p2'))
    await waitFor(() => expect(result.current.holdings).toEqual([]))
    await waitFor(() => expect(result.current.loadingHoldings).toBe(false))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(result.current.livePrices).toEqual({ AAPL: 200, NVDA: 120 })
  })

  it('prices a newly added ticker after saving a holding', async () => {
    fetch.mockImplementation((url) =>
      respond(
        decodeURIComponent(url).includes('MSFT')
          ? { AAPL: 200, NVDA: 120, MSFT: 400 }
          : { AAPL: 200, NVDA: 120 },
      ),
    )
    const { result } = setup()
    await waitFor(() => expect(result.current.livePrices.AAPL).toBe(200))
    await act(() => result.current.saveHolding(null, 'msft', 1, 300))
    await waitFor(() => expect(result.current.livePrices.MSFT).toBe(400))
    expect(result.current.holdings.map((h) => h.ticker)).toEqual(['AAPL', 'NVDA', 'AAPL', 'MSFT'])
  })
})
