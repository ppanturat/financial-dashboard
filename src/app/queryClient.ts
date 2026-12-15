import { QueryClient } from '@tanstack/react-query'

// market data is fetched on demand from a slow, rate-limited upstream, so:
// - staleTime: revisiting a ticker within a minute reuses the cached response
// - no automatic refetch on window focus, and no retries (same as before
//   TanStack Query: one request, one result)
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
})
