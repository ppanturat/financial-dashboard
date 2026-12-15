import { useState, useEffect, useRef } from 'react'
import { useTickerSearch } from '../search/useTickerSearch'
import { X } from 'lucide-react'
import type { MouseEvent } from 'react'
import type { Holding, WatchlistFolder } from '../../types/db'

interface HoldingModalProps {
  isOpen: boolean
  holding: Holding | null
  marketFolders: WatchlistFolder[]
  onClose: () => void
  onSave: (id: number | undefined, ticker: string, amount: number, buyPrice: number) => void
}

export function HoldingModal({
  isOpen,
  holding,
  marketFolders,
  onClose,
  onSave,
}: HoldingModalProps) {
  const [ticker, setTicker] = useState('')
  const [amount, setAmount] = useState<string | number>('')
  const [buyPrice, setBuyPrice] = useState<string | number>('')

  const [searchQuery, setSearchQuery] = useState('')
  const overlayRef = useRef<HTMLDivElement>(null)

  // resets the form when the modal opens for a (possibly different) holding
  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTicker(holding?.ticker || '')
      setAmount(holding?.amount || '')
      setBuyPrice(holding?.buy_price || '')
      setSearchQuery('')
    }
  }, [isOpen, holding])

  // close on Escape
  useEffect(() => {
    if (!isOpen) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [isOpen, onClose])

  const { results: searchResults, isSearching } = useTickerSearch(searchQuery, 300)

  if (!isOpen) return null

  const handleSave = () => {
    if (!ticker || !amount || !buyPrice) return alert('Please fill in all fields.')
    onSave(holding?.id, ticker, parseFloat(String(amount)), parseFloat(String(buyPrice)))
    onClose()
  }

  const handleSelectTicker = (sym: string) => {
    setTicker(sym)
    setSearchQuery('')
  }

  const handleOverlayClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === overlayRef.current) onClose()
  }

  return (
    <div className="hmodal-overlay" ref={overlayRef} onClick={handleOverlayClick}>
      <div className="hmodal-box">
        {/* header */}
        <div className="hmodal-header">
          <h3 className="hmodal-title">{holding ? 'Edit Holding' : 'Add Holding'}</h3>
          <button className="hmodal-close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="hmodal-body">
          {/* ticker search / picker — only shown when adding new */}
          {!holding && (
            <div className="hmodal-section">
              <div className="form-group">
                <label className="hmodal-label">Search Ticker</label>
                <input
                  className="hmodal-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search (e.g. MSFT, AAPL)…"
                  autoFocus
                />
                {searchQuery && (
                  <ul className="hmodal-search-list">
                    {isSearching ? (
                      <li className="hmodal-search-empty">Searching…</li>
                    ) : searchResults.length === 0 ? (
                      <li className="hmodal-search-empty">No matches found.</li>
                    ) : (
                      searchResults.map((r) => (
                        <li
                          key={r.symbol}
                          className="hmodal-search-item"
                          onClick={() => handleSelectTicker(r.symbol)}
                        >
                          <span className="hmodal-search-sym">{r.symbol}</span>
                          <span className="hmodal-search-name">{r.shortname}</span>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>

              {/* market folder quick-pick */}
              {!searchQuery && marketFolders && marketFolders.length > 0 && (
                <div className="hmodal-folder-section">
                  <span className="hmodal-section-label">Or pick from your watchlists</span>
                  <div className="hmodal-folder-list">
                    {marketFolders.map((f) => (
                      <div key={f.id} className="hmodal-folder-row">
                        <span className="hmodal-folder-name">{f.name}</span>
                        <div className="hmodal-ticker-chips">
                          {f.tickers?.map((t) => (
                            <button
                              key={t}
                              className={`hmodal-ticker-chip ${ticker === t ? 'selected' : ''}`}
                              onClick={() => handleSelectTicker(t)}
                            >
                              {t}
                            </button>
                          ))}
                          {(!f.tickers || f.tickers.length === 0) && (
                            <span className="hmodal-empty-note">Empty folder</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* form fields */}
          <div className="hmodal-section hmodal-fields">
            <div className="form-group">
              <label className="hmodal-label">Ticker Symbol</label>
              <input
                className={`hmodal-input hmodal-ticker-display ${ticker ? 'has-value' : ''}`}
                value={ticker}
                onChange={(e) => !holding && setTicker(e.target.value.toUpperCase())}
                placeholder="Select a ticker above"
                readOnly={!!holding}
              />
            </div>

            <div className="hmodal-row">
              <div className="form-group">
                <label className="hmodal-label">Shares</label>
                <input
                  type="number"
                  className="hmodal-input"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  min="0"
                  step="any"
                />
              </div>
              <div className="form-group">
                <label className="hmodal-label">Avg Buy Price ($)</label>
                <input
                  type="number"
                  className="hmodal-input"
                  value={buyPrice}
                  onChange={(e) => setBuyPrice(e.target.value)}
                  placeholder="0.00"
                  min="0"
                  step="any"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="hmodal-footer">
          <button className="hmodal-btn-cancel" onClick={onClose}>
            Cancel
          </button>
          <button
            className="hmodal-btn-save"
            onClick={handleSave}
            disabled={!ticker || !amount || !buyPrice}
          >
            Save Holding
          </button>
        </div>
      </div>
    </div>
  )
}
