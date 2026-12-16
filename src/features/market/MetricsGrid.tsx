import { useState, useEffect, useRef } from 'react'
import { METRIC_DEFS } from '../../lib/constants'
import { fmt } from '../../lib/formatters'
import { rate, scaleFor, TONE_COLOR, type Tone } from './ratings'
import type { Metrics } from '../../types/api'

type MetricDef = (typeof METRIC_DEFS)[number]
type MetricValue = Metrics[keyof Metrics] | undefined

interface MetricCardProps {
  def: MetricDef
  value: MetricValue
  metrics: Partial<Metrics> | null
  isEtf: boolean
  loading: boolean
  tooltipOpen: string | null
  onToggleTip: (key: string) => void
}

const TONE_DOT: Record<Tone, string> = {
  good: 'var(--green)',
  ok: 'rgba(255,255,255,0.35)',
  watch: 'var(--yellow)',
  bad: 'var(--red)',
}

// the tooltip's scale, built from the same bands that colour the tile
function ScaleBar({ metricKey, current }: { metricKey: string; current?: string }) {
  const steps = scaleFor(metricKey)
  if (!steps.length) return null
  return (
    <div style={{ marginTop: 10 }}>
      <div
        style={{
          fontSize: 'var(--fs-xs)',
          fontWeight: 700,
          color: 'rgba(255,255,255,0.45)',
          textTransform: 'uppercase',
          letterSpacing: '0.07em',
          marginBottom: 6,
        }}
      >
        Scale
      </div>
      {steps.map((st) => (
        <div
          key={st.range + st.label}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 'var(--fs-sm)',
            color: st.label === current ? '#fff' : 'rgba(255,255,255,0.65)',
            fontWeight: st.label === current ? 700 : 400,
            fontFamily: 'var(--font-body)',
            lineHeight: 1.5,
            marginBottom: 2,
          }}
        >
          <span
            aria-hidden
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: TONE_DOT[st.tone],
              flexShrink: 0,
            }}
          />
          <span>
            {st.range} · {st.label}
          </span>
        </div>
      ))}
    </div>
  )
}

// single metric card
function MetricCard({
  def,
  value,
  metrics,
  isEtf,
  loading,
  tooltipOpen,
  onToggleTip,
}: MetricCardProps) {
  // same rating the Metrics Summary and the Bull vs. Bear box use
  const rating = isEtf || loading ? null : rate(def.key, value as number | null, metrics)
  const color = rating ? TONE_COLOR[rating.tone] : ''
  const cardElRef = useRef<HTMLDivElement>(null)
  const isTooltipOpen = tooltipOpen === def.key

  // clamped horizontal shift (px) applied on top of the tooltip's default
  // translateX(-50%) centering, so it never overflows the viewport on
  // narrow (mobile) screens regardless of where the card sits in the grid —
  // measured against the card's real position rather than relying on CSS
  // :last-child/:nth-last-child selectors, which only cover grid-edge
  // cards, not a card overflowing from the middle of a narrow grid.
  const [tooltipShiftX, setTooltipShiftX] = useState(0)

  useEffect(() => {
    if (!isTooltipOpen) return

    const recompute = () => {
      const el = cardElRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const viewportWidth = window.innerWidth
      const tooltipWidth = Math.min(220, viewportWidth - 32) // matches CSS's min(220px, calc(100vw - 32px))
      const edgePadding = 8

      const cardCenterX = rect.left + rect.width / 2
      const naturalLeft = cardCenterX - tooltipWidth / 2
      const naturalRight = cardCenterX + tooltipWidth / 2

      let shift = 0
      if (naturalLeft < edgePadding) {
        shift = edgePadding - naturalLeft
      } else if (naturalRight > viewportWidth - edgePadding) {
        shift = viewportWidth - edgePadding - naturalRight
      }
      setTooltipShiftX(shift)
    }

    recompute()
    window.addEventListener('resize', recompute)
    return () => window.removeEventListener('resize', recompute)
  }, [isTooltipOpen])

  // keep the pointer arrow visually near the card even when the tooltip
  // box itself has been shifted to stay on-screen — clamped so it can't
  // slide outside the tooltip box's own bounds on extreme shifts
  const arrowShiftX = Math.max(-90, Math.min(90, -tooltipShiftX))

  return (
    <div ref={cardElRef} className={`metric-card ${color}`} style={{ position: 'relative' }}>
      {/* Label row */}
      <div className="metric-top">
        <span
          className="metric-label"
          style={{ fontSize: 'var(--fs-sm)', fontWeight: 700, letterSpacing: '0.04em' }}
        >
          {def.label}
        </span>

        {/* Info button — 24×24 touch target */}
        {!isEtf && (
          <button
            className="metric-info-btn"
            onClick={(e) => {
              e.stopPropagation()
              onToggleTip(def.key)
            }}
            aria-label={`Info about ${def.label}`}
            style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: tooltipOpen === def.key ? 'var(--shade-12)' : 'var(--shade-5)',
              border: '1px solid var(--shade-12)',
              fontSize: 'var(--fs-xs)',
              fontWeight: 700,
              color: tooltipOpen === def.key ? 'var(--text)' : 'var(--faint)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              fontFamily: 'var(--font-body)',
              transition: 'background .12s, color .12s',
            }}
          >
            i
          </button>
        )}
      </div>

      {/* Value */}
      <div
        className="metric-value"
        style={{
          fontSize: 'var(--fs-2xl)',
          fontWeight: 600,
          letterSpacing: '-0.02em',
          lineHeight: 1.1,
          marginTop: 4,
        }}
      >
        {loading ? (
          <span className="skeleton-val">—</span>
        ) : isEtf ? (
          <span className="skeleton-val" style={{ fontSize: 'var(--fs-base)' }}>
            N/A
          </span>
        ) : (
          fmt(value, def.type)
        )}
      </div>
      {rating && <div className="metric-rating">{rating.label}</div>}

      {/* Tooltip */}
      {isTooltipOpen && (
        <div
          className="metric-tooltip"
          role="tooltip"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: '50%',
            transform: `translateX(calc(-50% + ${tooltipShiftX}px))`,
            background: 'var(--tooltip-bg)',
            color: '#fff',
            borderRadius: 10,
            padding: '14px 16px',
            width: 'min(220px, calc(100vw - 32px))',
            zIndex: 200,
            boxShadow: '0 8px 32px rgba(0,0,0,0.35)',
            pointerEvents: 'none',
          }}
        >
          {/* Arrow — shifted opposite the tooltip box so it stays visually
              anchored over the card even when the box itself is clamped */}
          <div
            style={{
              position: 'absolute',
              top: -5,
              left: '50%',
              transform: `translateX(calc(-50% + ${arrowShiftX}px))`,
              width: 10,
              height: 10,
              background: 'var(--tooltip-bg)',
              clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)',
            }}
          />

          <div
            style={{ fontSize: 'var(--fs-md)', fontWeight: 700, color: '#fff', marginBottom: 6 }}
          >
            {def.label}
          </div>
          <p
            style={{
              margin: 0,
              fontSize: 'var(--fs-md)',
              lineHeight: 1.6,
              color: 'rgba(255,255,255,0.88)',
            }}
          >
            {def.meaning}
          </p>
          {def.useWhen && (
            <p
              style={{
                margin: '8px 0 0',
                fontSize: 'var(--fs-sm)',
                lineHeight: 1.55,
                color: 'rgba(255,255,255,0.88)',
              }}
            >
              <strong style={{ color: '#fff' }}>Use it when </strong>
              {def.useWhen}
            </p>
          )}
          <ScaleBar metricKey={def.key} current={rating?.label} />
        </div>
      )}
    </div>
  )
}

// main
interface MetricsGridProps {
  metrics: Metrics | null
  isEtf: boolean
  loading: boolean
}

export function MetricsGrid({ metrics, isEtf, loading }: MetricsGridProps) {
  const [tooltipOpen, setTooltipOpen] = useState<string | null>(null)
  const [category, setCategory] = useState('Key')
  const gridRef = useRef<HTMLDivElement>(null)

  // close tooltip on outside click
  useEffect(() => {
    if (!tooltipOpen) return
    const fn = (e: MouseEvent) => {
      if (gridRef.current && !gridRef.current.contains(e.target as Node)) {
        setTooltipOpen(null)
      }
    }
    document.addEventListener('mousedown', fn)
    return () => document.removeEventListener('mousedown', fn)
  }, [tooltipOpen])

  const toggleTip = (key: string) => setTooltipOpen((p) => (p === key ? null : key))

  const categories = ['Key', ...new Set(METRIC_DEFS.map((d) => d.category))]
  const visibleDefs =
    category === 'Key'
      ? METRIC_DEFS.filter((d) => d.primary)
      : METRIC_DEFS.filter((d) => d.category === category)

  return (
    <>
      <div className="section-header">
        <span
          className="section-title"
          style={{ fontSize: 'var(--fs-sm)', fontWeight: 700, letterSpacing: '0.1em' }}
        >
          Key Metrics
        </span>
        {isEtf && (
          <span className="etf-notice" style={{ fontSize: 'var(--fs-md)' }}>
            ETF — Individual financial metrics not applicable
          </span>
        )}
        {!isEtf && (
          <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--faint)', fontStyle: 'italic' }}>
            Click <strong style={{ fontFamily: 'var(--font-body)', fontStyle: 'normal' }}>i</strong>{' '}
            on any metric for explanation &amp; scale
          </span>
        )}
      </div>

      {!isEtf && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              style={{
                padding: '7px 16px',
                borderRadius: 999,
                cursor: 'pointer',
                border: `1px solid ${category === cat ? 'transparent' : 'var(--border-md)'}`,
                background: category === cat ? 'var(--accent)' : 'var(--surface-2)',
                color: category === cat ? '#fff' : 'var(--text)',
                fontSize: 'var(--fs-sm)',
                fontWeight: 600,
                fontFamily: 'var(--font-body), sans-serif',
                transition: 'all .15s',
                whiteSpace: 'nowrap',
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      <div
        ref={gridRef}
        className="metrics-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
          gap: 10,
        }}
      >
        {visibleDefs.map((def) => (
          <MetricCard
            key={def.key}
            def={def}
            value={metrics?.[def.key as keyof Metrics]}
            metrics={metrics}
            isEtf={isEtf}
            loading={loading}
            tooltipOpen={tooltipOpen}
            onToggleTip={toggleTip}
          />
        ))}
      </div>
    </>
  )
}
