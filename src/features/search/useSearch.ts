import { useState, type KeyboardEvent } from 'react'
import { useTickerSearch } from './useTickerSearch'

export function useSearch() {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)

  const { results } = useTickerSearch(query, 250)

  // new matches clear the keyboard highlight
  const [shownResults, setShownResults] = useState(results)
  if (results !== shownResults) {
    setShownResults(results)
    setSelectedIndex(-1)
  }

  const clear = () => {
    setQuery('')
    setSelectedIndex(-1)
  }
  const close = () => {
    setOpen(false)
    setSelectedIndex(-1)
  }

  const handleKey = (
    e: Pick<KeyboardEvent, 'key' | 'preventDefault'>,
    onSelect: (symbol: string) => void,
  ) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((i) => Math.max(i - 1, -1))
    } else if (e.key === 'Enter' && query.trim()) {
      e.preventDefault()
      const chosen = selectedIndex >= 0 ? results[selectedIndex]?.symbol : query.trim()
      if (chosen) {
        onSelect(chosen)
        clear()
        close()
      }
    } else if (e.key === 'Escape') {
      close()
    }
  }

  return {
    query,
    setQuery,
    results,
    open,
    setOpen,
    selectedIndex,
    setSelectedIndex,
    clear,
    close,
    handleKey,
  }
}
