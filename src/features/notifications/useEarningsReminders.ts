import { useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabaseClient'
import { api } from '../../lib/api'
import { daysUntil, EARNINGS_WINDOW_DAYS } from './notifications'
import { notificationKeys } from './useNotifications'

const SIX_HOURS = 6 * 3600_000

/** tickers in the user's watchlists and (non-empty) holdings, sorted, no duplicates */
async function followedTickers(userId: string) {
  const [items, holdings] = await Promise.all([
    supabase.from('portfolio_items').select('ticker').eq('user_id', userId),
    supabase.from('portfolio_holdings').select('ticker').eq('user_id', userId).gt('amount', 0),
  ])
  const rows = [...(items.data ?? []), ...(holdings.data ?? [])] as { ticker: string }[]
  return [...new Set(rows.map((r) => r.ticker.toUpperCase()))].sort()
}

/**
 * Earnings reminders. Every few hours while the app is open, looks up the next
 * earnings date of each stock the user watches or holds, and asks the database
 * to remind them of any within a week. The database checks the stock is theirs
 * and reminds once per report. Mount once, in App.
 */
export function useEarningsReminders(session: Session | null) {
  const userId = session?.user.id ?? ''
  const queryClient = useQueryClient()
  const asked = useRef(new Set<string>())

  const { data: dates } = useQuery({
    queryKey: ['earningsReminders', userId],
    enabled: !!userId,
    staleTime: SIX_HOURS,
    refetchInterval: SIX_HOURS,
    queryFn: async ({ signal }) => {
      const tickers = await followedTickers(userId)
      if (!tickers.length) return {}
      return api.earnings(tickers.join(','), signal)
    },
  })

  useEffect(() => {
    if (!dates) return
    const due = Object.entries(dates).filter(([ticker, { date }]) => {
      if (!date || asked.current.has(`${ticker}:${date}`)) return false
      const n = daysUntil(date)
      return n >= 0 && n <= EARNINGS_WINDOW_DAYS
    })
    if (!due.length) return
    ;(async () => {
      const results = await Promise.all(
        due.map(([ticker, { date }]) => {
          asked.current.add(`${ticker}:${date}`)
          return supabase.rpc('notify_earnings', { p_ticker: ticker, p_date: date })
        }),
      )
      if (results.some((r) => r.data === true))
        queryClient.invalidateQueries({ queryKey: notificationKeys.list(userId) })
    })()
  }, [dates, userId, queryClient])
}
