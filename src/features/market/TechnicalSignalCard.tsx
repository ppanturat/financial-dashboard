import { useState, useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CardInfo } from './CardInfo'
import { evaluateTechnicalSignal } from './assessmentEngine'
import { Check, X } from 'lucide-react'

type InfoId = 'rsi' | 'sma' | 'volume'

const INFO: Record<InfoId, { what: string; good: string; bad: string }> = {
  rsi: {
    what: 'RSI (Relative Strength Index) measures how fast and how much a price has moved over 14 days, on a 0-100 scale.',
    good: 'Below 30 = oversold. A cross back above 30 within the last 3 sessions signals momentum turning up from an oversold dip.',
    bad: 'Staying below 30, or never crossing back up, means selling pressure is still in control.',
  },
  sma: {
    what: 'SMA-50 (50-day simple moving average) is the average closing price over the last 50 trading days — a common trend baseline.',
    good: 'Price above the SMA-50 suggests the medium-term trend is up.',
    bad: 'Price below the SMA-50 suggests the medium-term trend is still down.',
  },
  volume: {
    what: "The last completed session's trading volume compared to the 20-day average volume.",
    good: 'Volume ≥ 110% of average means the move is backed by unusually strong participation, not a quiet drift.',
    bad: "Volume at or below average means there's less conviction behind the price move.",
  },
}

function InfoTip({
  id,
  open,
  onToggle,
}: {
  id: InfoId
  open: boolean
  onToggle: (id: InfoId) => void
}) {
  const info = INFO[id]
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onToggle(id)
        }}
        aria-label="What is this?"
        style={{
          width: 18,
          height: 18,
          borderRadius: '50%',
          flexShrink: 0,
          background: open ? 'var(--shade-12)' : 'var(--shade-5)',
          border: '1px solid var(--shade-12)',
          fontSize: 'var(--fs-2xs)',
          fontWeight: 700,
          fontFamily: 'var(--font-body)',
          color: open ? 'var(--text)' : 'var(--faint)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        i
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: 0,
            zIndex: 200,
            background: 'var(--tooltip-bg)',
            color: '#fff',
            borderRadius: 10,
            padding: '12px 14px',
            width: 240,
            boxShadow: '0 8px 32px rgba(0,0,0,0.35)',
            pointerEvents: 'none',
          }}
        >
          <div style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.5, marginBottom: 8 }}>
            {info.what}
          </div>
          <div
            style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.5, color: '#86efac', marginBottom: 4 }}
          >
            <strong>Good:</strong> {info.good}
          </div>
          <div style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.5, color: '#fca5a5' }}>
            <strong>Bad:</strong> {info.bad}
          </div>
        </div>
      )}
    </span>
  )
}

interface CriterionRowProps {
  id: InfoId
  pass: boolean
  label: string
  detail: string | null
  tooltipOpen: InfoId | null
  onToggleTip: (id: InfoId) => void
}

function CriterionRow({ id, pass, label, detail, tooltipOpen, onToggleTip }: CriterionRowProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
      <span
        style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          flexShrink: 0,
          marginTop: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 'var(--fs-xs)',
          fontWeight: 700,
          color: '#fff',
          background: pass ? 'var(--green-text)' : 'var(--gray-light)',
        }}
      >
        {pass ? (
          <Check size={12} strokeWidth={3} aria-hidden="true" />
        ) : (
          <X size={12} strokeWidth={3} aria-hidden="true" />
        )}
      </span>
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 'var(--fs-md)',
            fontWeight: 600,
            color: 'var(--text)',
          }}
        >
          {label}
          <InfoTip id={id} open={tooltipOpen === id} onToggle={onToggleTip} />
        </div>
        {detail && (
          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--faint)', marginTop: 1 }}>
            {detail}
          </div>
        )}
      </div>
    </div>
  )
}

export function TechnicalSignalCard({ ticker, isEtf }: { ticker: string; isEtf: boolean }) {
  const [tooltipOpen, setTooltipOpen] = useState<InfoId | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  const { data: result } = useQuery({
    queryKey: ['technicalSignal', ticker],
    queryFn: () => evaluateTechnicalSignal(ticker),
    enabled: Boolean(ticker) && !isEtf,
  })

  useEffect(() => {
    if (!tooltipOpen) return
    const fn = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) setTooltipOpen(null)
    }
    document.addEventListener('mousedown', fn)
    return () => document.removeEventListener('mousedown', fn)
  }, [tooltipOpen])

  if (isEtf || !result) return null

  const fmtVol = (v: number | null) =>
    v == null
      ? '—'
      : v >= 1e6
        ? `${(v / 1e6).toFixed(1)}M`
        : v >= 1e3
          ? `${(v / 1e3).toFixed(0)}K`
          : v
  const fmtDate = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  const toggleTip = (id: InfoId) => setTooltipOpen((p) => (p === id ? null : id))

  return (
    <div
      ref={cardRef}
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderTop: `3px solid ${result.signal ? 'var(--green-text)' : 'var(--gray-light)'}`,
        borderRadius: 'var(--r)',
        padding: '20px 24px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span
            style={{
              fontSize: 'var(--fs-2xs)',
              fontWeight: 700,
              color: '#fff',
              background: 'var(--accent)',
              padding: '4px 10px',
              borderRadius: 4,
              textTransform: 'uppercase',
              letterSpacing: '.06em',
            }}
          >
            Technical Trigger
          </span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--fs-md)',
              color: 'var(--faint)',
            }}
          >
            {ticker} · RSI / SMA / Volume
          </span>
        </div>
        <span
          style={{
            fontSize: 'var(--fs-sm)',
            fontWeight: 700,
            padding: '6px 14px',
            borderRadius: 24,
            color: result.signal ? 'var(--green-text)' : 'var(--muted)',
            background: result.signal
              ? 'color-mix(in srgb, var(--green-text) 9%, transparent)'
              : 'var(--surface-2)',
            border: `1px solid ${result.signal ? 'color-mix(in srgb, var(--green-text) 27%, transparent)' : 'var(--border-md)'}`,
          }}
        >
          {!result.available ? 'No Data' : result.signal ? 'Buy Signal Active' : 'No Signal'}
        </span>
      </div>

      {!result.available ? (
        <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--muted)', lineHeight: 1.6 }}>
          Not enough daily price history to check this trigger right now. It needs at least 50
          trading days of closes and volume.
        </p>
      ) : (
        <>
          <div style={{ display: 'grid', gap: 14 }}>
            <CriterionRow
              id="rsi"
              pass={result.rsiCrossedUp}
              label="14-day RSI crossed above 30 in the last 3 sessions"
              detail={result.rsi != null ? `Current RSI: ${result.rsi.toFixed(1)}` : null}
              tooltipOpen={tooltipOpen}
              onToggleTip={toggleTip}
            />
            <CriterionRow
              id="sma"
              pass={result.aboveSMA50}
              label="Price above the 50-day SMA"
              detail={
                result.sma50 != null
                  ? `Close ${result.currentPrice?.toFixed(2)} vs SMA ${result.sma50.toFixed(2)}`
                  : null
              }
              tooltipOpen={tooltipOpen}
              onToggleTip={toggleTip}
            />
            <CriterionRow
              id="volume"
              pass={result.volumeSpike}
              label="Volume ≥ 110% of the 20-day average"
              detail={
                result.avgVolume20 != null
                  ? `Last session ${fmtVol(result.todayVolume)} vs avg ${fmtVol(result.avgVolume20)}`
                  : null
              }
              tooltipOpen={tooltipOpen}
              onToggleTip={toggleTip}
            />
          </div>
          {result.asOf && (
            <p
              style={{
                margin: '16px 0 0',
                fontSize: 'var(--fs-xs)',
                color: 'var(--faint)',
              }}
            >
              Based on daily closes through {fmtDate(result.asOf)}. Today&apos;s session counts once
              the market closes.
            </p>
          )}
        </>
      )}
      <div style={{ marginTop: 16 }}>
        <CardInfo id="technical" />
      </div>
    </div>
  )
}
