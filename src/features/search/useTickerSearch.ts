import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../../lib/api'
import type { SearchQuote } from '../../types/api'

const NO_RESULTS: SearchQuote[] = []

/** returns `value` once it has stopped changing for `ms` milliseconds */
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

/**
 * debounced ticker search. the query is upper-cased and trimmed; a blank
 * query shows no results straight away. while a new search is on its way
 * the previous matches stay on screen, and a failed search shows none.
 */
export function useTickerSearch(query: string, delayMs: number) {
  const term = query.toUpperCase().trim()
  const debounced = useDebouncedValue(term, delayMs)

  const search = useQuery({
    queryKey: ['search', debounced],
    queryFn: ({ signal }) => api.search(debounced, signal),
    enabled: term !== '' && debounced !== '',
    placeholderData: keepPreviousData,
  })

  const results = term && debounced ? (search.data?.results ?? NO_RESULTS) : NO_RESULTS
  const isSearching = term !== '' && (debounced !== term || search.isFetching)
  return { results, isSearching }
}
