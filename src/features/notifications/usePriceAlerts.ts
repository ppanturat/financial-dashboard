import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabaseClient'
import { api } from '../../lib/api'
import type { PriceAlert } from '../../types/db'
import { notificationKeys } from './useNotifications'

export const priceAlertKeys = {
  list: (userId: string) => ['priceAlerts', userId] as const,
  prices: (tickers: string) => ['priceAlertPrices', tickers] as const,
}

/** how often open alerts are checked against live prices while the app is open */
export const ALERT_CHECK_MS = 5 * 60_000

/** true when `price` has reached the alert's target */
export function isAlertHit(alert: Pick<PriceAlert, 'direction' | 'target_price'>, price: number) {
  if (!Number.isFinite(price) || price <= 0) return false
  return alert.direction === 'above' ? price >= alert.target_price : price <= alert.target_price
}

function usePriceAlertList(session: Session | null) {
  const userId = session?.user.id ?? ''
  return useQuery({
    queryKey: priceAlertKeys.list(userId),
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('price_alerts')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as PriceAlert[]
    },
  })
}

/** the user's price alerts, with create and delete */
export function usePriceAlerts(session: Session | null) {
  const userId = session?.user.id ?? ''
  const queryClient = useQueryClient()
  const key = priceAlertKeys.list(userId)
  const query = usePriceAlertList(session)

  const create = useMutation({
    mutationFn: async (alert: Pick<PriceAlert, 'ticker' | 'direction' | 'target_price'>) => {
      const { data, error } = await supabase
        .from('price_alerts')
        .insert({ ...alert, ticker: alert.ticker.toUpperCase(), user_id: userId })
        .select()
        .single()
      if (error) throw error
      return data as PriceAlert
    },
    onSuccess: (row) => queryClient.setQueryData<PriceAlert[]>(key, (old) => [row, ...(old ?? [])]),
  })

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from('price_alerts').delete().eq('id', id)
      if (error) throw error
    },
    onMutate: (id) =>
      queryClient.setQueryData<PriceAlert[]>(key, (old) => (old ?? []).filter((a) => a.id !== id)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })

  return {
    alerts: query.data ?? [],
    unavailable: query.isError,
    createAlert: create.mutateAsync,
    creating: create.isPending,
    createError: create.error,
    removeAlert: (id: number) => remove.mutate(id),
  }
}

/**
 * Checks open alerts against live prices every few minutes while the app is
 * open. A hit is marked triggered in the database, which puts a notification
 * in the bell (see the notifications migration). Mount once, in App.
 */
export function usePriceAlertChecker(session: Session | null) {
  const userId = session?.user.id ?? ''
  const queryClient = useQueryClient()
  const { data: alerts } = usePriceAlertList(session)
  const open = (alerts ?? []).filter((a) => !a.triggered_at)
  const tickers = [...new Set(open.map((a) => a.ticker))].sort().join(',')

  const { data: prices } = useQuery({
    queryKey: priceAlertKeys.prices(tickers),
    enabled: !!tickers,
    staleTime: ALERT_CHECK_MS,
    refetchInterval: ALERT_CHECK_MS,
    queryFn: ({ signal }) => api.bulkPrices(tickers, signal),
  })

  useEffect(() => {
    if (!prices || !open.length) return
    const hits = open.filter((a) => isAlertHit(a, prices[a.ticker]))
    if (!hits.length) return
    ;(async () => {
      const now = new Date().toISOString()
      await Promise.all(
        hits.map((a) =>
          supabase
            .from('price_alerts')
            .update({ triggered_at: now, triggered_price: prices[a.ticker] })
            .eq('id', a.id)
            .is('triggered_at', null),
        ),
      )
      queryClient.invalidateQueries({ queryKey: priceAlertKeys.list(userId) })
      queryClient.invalidateQueries({ queryKey: notificationKeys.list(userId) })
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prices, alerts])
}
