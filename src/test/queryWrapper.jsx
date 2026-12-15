import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// a fresh QueryClient per test so cached responses never leak between tests
export function makeQueryWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function QueryWrapper({ children }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}
