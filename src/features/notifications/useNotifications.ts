import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabaseClient'
import type { AppNotification } from '../../types/db'

export const notificationKeys = {
  list: (userId: string) => ['notifications', userId] as const,
}

const COLUMNS =
  'id, user_id, actor_id, type, data, read_at, created_at, actor:profiles!notifications_actor_id_fkey(id, username, name, avatar_url)'

/** how many recent notifications the bell shows */
export const NOTIFICATION_LIMIT = 30

/**
 * The bell's notifications. The database makes them (follow requests, accepted
 * follows, friends' trades, price alerts), so this hook only reads them, marks
 * them read and clears them. Polled every minute and when the window regains
 * focus; polling stops if the table is missing (migration not applied yet).
 */
export function useNotifications(session: Session | null) {
  const userId = session?.user.id ?? ''
  const queryClient = useQueryClient()
  const key = notificationKeys.list(userId)

  const query = useQuery({
    queryKey: key,
    enabled: !!userId,
    staleTime: 20_000,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => (q.state.status === 'error' ? false : 60_000),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select(COLUMNS)
        .order('created_at', { ascending: false })
        .limit(NOTIFICATION_LIMIT)
      if (error) throw error
      return (data ?? []) as unknown as AppNotification[]
    },
  })

  const notifications = query.data ?? []
  const unreadCount = notifications.filter((n) => !n.read_at).length

  // optimistic: change the cached list right away, refetch afterwards
  const patchCache = (fn: (list: AppNotification[]) => AppNotification[]) =>
    queryClient.setQueryData<AppNotification[]>(key, (old) => fn(old ?? []))

  const markRead = useMutation({
    mutationFn: async (ids: number[] | 'all') => {
      let q = supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .is('read_at', null)
      q = ids === 'all' ? q.eq('user_id', userId) : q.in('id', ids)
      const { error } = await q
      if (error) throw error
    },
    onMutate: (ids) => {
      const now = new Date().toISOString()
      patchCache((list) =>
        list.map((n) =>
          !n.read_at && (ids === 'all' || ids.includes(n.id)) ? { ...n, read_at: now } : n,
        ),
      )
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })

  const clearAll = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('notifications').delete().eq('user_id', userId)
      if (error) throw error
    },
    onMutate: () => patchCache(() => []),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })

  return {
    notifications,
    unreadCount,
    loading: query.isLoading,
    unavailable: query.isError,
    refresh: () => queryClient.invalidateQueries({ queryKey: key }),
    markRead: (ids: number[]) => ids.length && markRead.mutate(ids),
    markAllRead: () => unreadCount && markRead.mutate('all'),
    clearAll: () => clearAll.mutate(),
  }
}
