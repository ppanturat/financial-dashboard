import type { KeyboardEvent, Ref } from 'react'
import { Search, X } from 'lucide-react'
import type { SearchQuote } from '../../types/api'

export interface SearchBarProps {
  query: string
  results: SearchQuote[]
  open: boolean
  selectedIndex: number
  onQueryChange: (query: string) => void
  onFocus: () => void
  onKey: (e: KeyboardEvent<HTMLInputElement>, onSelect: (symbol: string) => void) => void
  onSelect: (symbol: string) => void
  onClear: () => void
  searchRef?: Ref<HTMLDivElement>
}

export function SearchBar({
  query,
  results,
  open,
  selectedIndex,
  onQueryChange,
  onFocus,
  onKey,
  onSelect,
  onClear,
  searchRef,
}: SearchBarProps) {
  return (
    <div className="search-wrap" ref={searchRef}>
      <div className="search-box">
        <span className="search-icon">
          <Search size={15} aria-hidden="true" />
        </span>
        <input
          type="text"
          placeholder="Search Ticker..."
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={onFocus}
          onKeyDown={(e) => onKey(e, onSelect)}
        />
        {query && (
          <button className="search-clear" onClick={onClear}>
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      {open && query && (
        <ul className="search-drop">
          {results.length === 0 ? (
            <li
              className="drop-empty"
              onClick={() => {
                onSelect(query.trim())
                onClear()
              }}
            >
              Press Enter to add "{query.toUpperCase()}"
            </li>
          ) : (
            results.map((r, i) => (
              <li
                key={r.symbol}
                className={`drop-item ${i === selectedIndex ? 'highlighted' : ''}`}
                onClick={() => {
                  onSelect(r.symbol)
                  onClear()
                }}
              >
                <span className="drop-symbol">{r.symbol}</span>
                <span className="drop-name">{r.shortname ?? r.longname ?? ''}</span>
                <span className="drop-type">{r.quoteType?.toLowerCase()}</span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
