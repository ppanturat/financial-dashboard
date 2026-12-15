import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { BellPlus, Check, TrendingDown, TrendingUp, X } from 'lucide-react'
import { usePriceAlerts } from '../hooks/usePriceAlerts'
import type { PriceAlert } from '../types/db'
import { directionFor } from '../lib/notifications'
import styles from './PriceAlerts.module.css'

const money = (n: number) => `$${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`

/**
 * Price alerts for one stock, under the price row on the Market view: a button
 * that opens a small form, and a chip for each alert on this ticker. A hit
 * alert goes to the notification bell.
 */
export function PriceAlerts({
  ticker,
  currentPrice,
  session,
}: {
  ticker: string
  currentPrice: number | null | undefined
  session: Session | null
}) {
  const { alerts, unavailable, createAlert, creating, removeAlert } = usePriceAlerts(session)
  const [formOpen, setFormOpen] = useState(false)
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')

  if (unavailable) return null

  const mine = alerts.filter((a) => a.ticker === ticker)
  const price = typeof currentPrice === 'number' && currentPrice > 0 ? currentPrice : null
  const value = Number(target)
  const valid = target.trim() !== '' && Number.isFinite(value) && value > 0
  const direction = valid ? directionFor(value, price) : 'above'

  const openForm = () => {
    setTarget(price ? String(Number(price.toFixed(2))) : '')
    setError('')
    setFormOpen(true)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return setError('Enter a price above 0.')
    try {
      await createAlert({ ticker, direction, target_price: value })
      setFormOpen(false)
    } catch (err) {
      setError((err as Error)?.message || 'Could not save the alert.')
    }
  }

  return (
    <div className={styles.row}>
      {!formOpen && (
        <button type="button" className={styles.addBtn} onClick={openForm}>
          <BellPlus size={16} aria-hidden="true" />
          Price alert
        </button>
      )}

      {formOpen && (
        <form className={styles.form} onSubmit={submit}>
          <label className={styles.label} htmlFor="price-alert-target">
            Alert me when {ticker} {direction === 'below' ? 'falls to' : 'rises to'}
          </label>
          <div className={styles.inputWrap}>
            <span className={styles.currency}>$</span>
            <input
              id="price-alert-target"
              className={styles.input}
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={target}
              onChange={(e) => {
                setTarget(e.target.value)
                setError('')
              }}
              autoFocus
            />
          </div>
          <button type="submit" className={styles.save} disabled={creating || !valid}>
            Save
          </button>
          <button
            type="button"
            className={styles.cancel}
            onClick={() => setFormOpen(false)}
            aria-label="Cancel"
          >
            <X size={16} aria-hidden="true" />
          </button>
          {error && <span className={styles.error}>{error}</span>}
        </form>
      )}

      {mine.map((a) => (
        <AlertChip key={a.id} alert={a} onRemove={() => removeAlert(a.id)} />
      ))}
    </div>
  )
}

function AlertChip({ alert, onRemove }: { alert: PriceAlert; onRemove: () => void }) {
  const hit = !!alert.triggered_at
  const Icon = hit ? Check : alert.direction === 'below' ? TrendingDown : TrendingUp
  const text = `${alert.direction === 'below' ? 'Below' : 'Above'} ${money(alert.target_price)}`
  return (
    <span
      className={`${styles.chip} ${hit ? styles.chipHit : ''}`}
      title={hit ? `Hit at ${money(alert.triggered_price ?? alert.target_price)}` : 'Waiting'}
    >
      <Icon size={14} aria-hidden="true" />
      {text}
      {hit && <span className={styles.hitLabel}>hit</span>}
      <button
        type="button"
        className={styles.chipRemove}
        onClick={onRemove}
        aria-label={`Delete alert ${text}`}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </span>
  )
}
