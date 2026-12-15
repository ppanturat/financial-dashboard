import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabaseClient'
import type { NotificationType } from '../../types/db'

export const notificationSettingsKey = (userId: string) => ['notificationSettings', userId] as const

/**
 * Which notification types the user muted. Muted types are never created
 * (a database trigger drops them), so this only reads and saves the list.
 */
export function useNotificationSettings(session: Session | null) {
  const userId = session?.user.id ?? ''
  const queryClient = useQueryClient()
  const key = notificationSettingsKey(userId)

  const query = useQuery({
    queryKey: key,
    enabled: !!userId,
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notification_settings')
        .select('muted_types')
        .eq('user_id', userId)
        .maybeSingle()
      if (error) throw error
      return (data?.muted_types ?? []) as NotificationType[]
    },
  })

  const save = useMutation({
    mutationFn: async (muted: NotificationType[]) => {
      const { error } = await supabase
        .from('notification_settings')
        .upsert({ user_id: userId, muted_types: muted, updated_at: new Date().toISOString() })
      if (error) throw error
    },
    onMutate: (muted) => {
      const previous = queryClient.getQueryData<NotificationType[]>(key)
      queryClient.setQueryData(key, muted)
      return { previous }
    },
    onError: (_err, _muted, ctx) => queryClient.setQueryData(key, ctx?.previous ?? []),
  })

  const muted = query.data ?? []
  return {
    muted,
    unavailable: query.isError,
    isMuted: (type: NotificationType) => muted.includes(type),
    toggle: (type: NotificationType) =>
      save.mutate(muted.includes(type) ? muted.filter((t) => t !== type) : [...muted, type]),
  }
}
