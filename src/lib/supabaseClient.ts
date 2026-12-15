import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// noop client, used when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are absent.
// returns real Promise.resolve({ data, error }) from every auth method (not a
// Proxy) so callers behave correctly even when supabase isn't configured.

const NOT_CONFIGURED = new Error(
  'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
)

function noopClient() {
  const noData = () => Promise.resolve({ data: null, error: NOT_CONFIGURED })

  // auth namespace, every method returns Promise<{data, error}>
  const auth = {
    signInWithPassword: noData,
    signUp: noData,
    signOut: noData,
    getSession: () => Promise.resolve({ data: { session: null }, error: null }),
    getUser: () => Promise.resolve({ data: { user: null }, error: null }),
    // onAuthStateChange must return { data: { subscription: { unsubscribe } } }
    // so useAuth can call subscription.unsubscribe() in cleanup without crashing.
    onAuthStateChange: (callback: (event: string, session: null) => void) => {
      // fire immediately with null session so the app unblocks right away
      // instead of waiting for the 5-second timeout in useAuth.
      setTimeout(() => callback('INITIAL_SESSION', null), 0)
      return {
        data: {
          subscription: { unsubscribe: () => {} },
        },
      }
    },
  }

  // from() query builder — all terminal methods return noData()
  const queryBuilder = () => {
    const q: Record<string, unknown> = {
      select: () => q,
      insert: noData,
      update: noData,
      upsert: noData,
      delete: noData,
      eq: () => q,
      neq: () => q,
      in: () => q,
      limit: () => q,
      single: noData,
      maybeSingle: noData,
    }
    return q
  }

  // storage namespace
  const storage = {
    from: () => ({
      upload: noData,
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
    }),
  }

  return { auth, from: queryBuilder, storage, rpc: noData }
}

// ─────────────────────────────────────────────────────────────────────────────

// the noop client only covers the calls the app makes, so it is cast to the
// real client's type; the app is typed against the real client
export const supabase: SupabaseClient =
  url && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          storageKey: 'sb-session',
          storage: window.localStorage,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : (noopClient() as unknown as SupabaseClient)
