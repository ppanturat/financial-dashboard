// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { makeQueryWrapper } from '../../test/queryWrapper'

const db = vi.hoisted(() => ({ rpc: [] }))
vi.mock('../../lib/supabaseClient', () => {
  const rows = {
    portfolio_items: [{ ticker: 'NVDA' }, { ticker: 'aapl' }],
    portfolio_holdings: [{ ticker: 'NVDA' }, { ticker: 'KO' }],
  }
  const builder = (table) => {
    const q = {
      select: () => q,
      eq: () => q,
      gt: () => q,
      then: (resolve) => resolve({ data: rows[table], error: null }),
    }
    return q
  }
  return {
    supabase: {
      from: builder,
      rpc: (name, args) => {
        db.rpc.push([name, args])
        return Promise.resolve({ data: true, error: null })
      },
    },
  }
})

import { useEarningsReminders } from './useEarningsReminders'

const iso = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

let fetchMock
beforeEach(() => {
  db.rpc = []
  fetchMock = vi.fn((url) =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve(
          url.includes('/earnings')
            ? { AAPL: { date: iso(2) }, KO: { date: iso(30) }, NVDA: { date: null } }
            : {},
        ),
    }),
  )
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('useEarningsReminders', () => {
  it('asks once for watched or held stocks reporting within a week', async () => {
    renderHook(() => useEarningsReminders({ user: { id: 'u1' } }), { wrapper: makeQueryWrapper() })
    await waitFor(() => expect(db.rpc).toHaveLength(1))
    expect(fetchMock.mock.calls[0][0]).toContain(encodeURIComponent('AAPL,KO,NVDA'))
    expect(db.rpc[0]).toEqual(['notify_earnings', { p_ticker: 'AAPL', p_date: iso(2) }])
  })

  it('does nothing when signed out', async () => {
    renderHook(() => useEarningsReminders(null), { wrapper: makeQueryWrapper() })
    await new Promise((r) => setTimeout(r, 50))
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
