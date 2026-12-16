// border-top accent only — border-left bleeds as a visible line in flex gaps
import { useValuation } from './useMarketQueries'
import { CardInfo } from './CardInfo'
import { alpha } from '../../lib/theme'

const FLAG_CONFIG = {
  'Deep Discount': {
    color: 'var(--green)',
    bg: 'var(--green-bg)',
    border: 'var(--green-border-strong)',
    icon: '↓',
    label: 'Deep Discount',
    detail: 'Trading significantly below its historical P/E median — potential value opportunity.',
  },
  'Heavy Premium': {
    color: 'var(--red)',
    bg: 'var(--red-bg)',
    border: 'var(--red-border-strong)',
    icon: '↑',
    label: 'Heavy Premium',
    detail:
      'Trading well above its historical P/E median — elevated expectations embedded in price.',
  },
  // neutral grey, like a neutral metric tile: fair value is not a warning
  'Fair Value': {
    color: 'var(--muted)',
    bg: 'var(--surface-2)',
    border: 'var(--border-md)',
    icon: '≈',
    label: 'Fair Value',
    detail: 'Current P/E is broadly in line with its historical median — balanced risk/reward.',
  },
}

export function ValuationBadge({ ticker }: { ticker: string }) {
  const query = useValuation(ticker)
  const data = query.data ?? null
  // without a ticker nothing is fetched and the badge stays hidden, as before
  const loading = !ticker || query.isPending

  if (loading || !data || data.error) return null
  if (!data.valuation_flag || !data.current_pe) return null

  const cfg = FLAG_CONFIG[data.valuation_flag] ?? FLAG_CONFIG['Fair Value']
  const discountPct =
    data.discount_pct != null ? Math.abs(data.discount_pct * 100).toFixed(0) : null
  const direction = (data.discount_pct as number) < 0 ? 'below' : 'above'
  const currentPE = data.current_pe?.toFixed(1)
  const medianPE = data.historical_median_pe?.toFixed(1)

  return (
    <div
      style={{
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderTop: `3px solid ${cfg.color}`,
        borderRadius: 8,
        padding: '10px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div
          style={{
            width: 22,
            height: 22,
            borderRadius: '50%',
            background: alpha(cfg.color, '18'),
            border: `1px solid ${alpha(cfg.color, '44')}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 'var(--fs-sm)',
            fontWeight: 700,
            color: cfg.color,
            flexShrink: 0,
          }}
        >
          {cfg.icon}
        </div>
        <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 700, color: cfg.color }}>
          {cfg.label}
        </span>
      </div>

      <div style={{ display: 'flex', gap: 12 }}>
        <div>
          <div
            style={{
              fontSize: 'var(--fs-2xs)',
              color: 'var(--text-3)',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            P/E (TTM)
          </div>
          <div
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--fs-md)',
              fontWeight: 700,
              color: cfg.color,
            }}
          >
            {currentPE ?? '—'}×
          </div>
        </div>
        <div style={{ width: 1, background: 'var(--shade-8)', alignSelf: 'stretch' }} />
        <div>
          <div
            style={{
              fontSize: 'var(--fs-2xs)',
              color: 'var(--text-3)',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            Hist. Median P/E
          </div>
          <div
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--fs-md)',
              fontWeight: 700,
              color: 'var(--ink)',
            }}
          >
            {medianPE ?? '—'}×
          </div>
        </div>
        {discountPct && (
          <>
            <div style={{ width: 1, background: 'var(--shade-8)', alignSelf: 'stretch' }} />
            <div>
              <div
                style={{
                  fontSize: 'var(--fs-2xs)',
                  color: 'var(--text-3)',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                Spread
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--fs-md)',
                  fontWeight: 700,
                  color: cfg.color,
                }}
              >
                {discountPct}% {direction}
              </div>
            </div>
          </>
        )}
      </div>

      <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-3)', lineHeight: 1.5 }}>
        {cfg.detail}
      </p>
      <CardInfo id="valuation" />
    </div>
  )
}
