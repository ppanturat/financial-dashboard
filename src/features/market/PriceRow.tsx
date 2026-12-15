import { useQuery } from '@tanstack/react-query'
import { TIMEFRAMES } from '../../lib/constants'
import { getStockSegments, getSegmentStyle, fetchFallbackSegment } from './stockSegments'
import { api } from '../../lib/api'
import type { Timeframe } from '../../types/api'

interface PriceRowProps {
  ticker: string
  isEtf: boolean
  currentPrice: number | null
  priceChange: number | null
  timeframe: Timeframe
  onTimeframeChange: (tf: Timeframe) => void
}

export function PriceRow({
  ticker,
  isEtf,
  currentPrice,
  priceChange,
  timeframe,
  onTimeframeChange,
}: PriceRowProps) {
  const baseSegments = getStockSegments(ticker, isEtf)
  // a looked-up sector badge for tickers missing from the built-in map
  const { data: fallbackTags } = useQuery({
    queryKey: ['sectorTags', ticker, Boolean(isEtf)],
    queryFn: () => fetchFallbackSegment(ticker, isEtf, api),
  })

  const segments = fallbackTags?.length ? fallbackTags : baseSegments

  return (
    <div className="price-row">
      <div className="price-left">
        <span className="price-ticker">{ticker}</span>

        {/* Colored segment badges */}
        {segments.map((segment: string) => {
          const style = getSegmentStyle(segment)
          return (
            <span
              key={segment}
              style={{
                fontSize: 'var(--fs-2xs)',
                fontWeight: 700,
                color: style.text,
                background: style.bg,
                border: `1px solid ${style.border}`,
                padding: '2px 6px',
                borderRadius: 4,
                letterSpacing: '.06em',
                textTransform: 'uppercase',
                alignSelf: 'center',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {segment}
            </span>
          )
        })}

        <span className="price-main">
          {currentPrice != null ? (
            <span className="price-value">
              $
              {currentPrice.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          ) : (
            <span className="price-value price-skeleton">——</span>
          )}

          {priceChange !== null && (
            <span className={`price-delta ${priceChange >= 0 ? 'up' : 'down'}`}>
              {priceChange >= 0 ? '▲' : '▼'} {Math.abs(priceChange).toFixed(2)}%
            </span>
          )}
        </span>
      </div>

      <div className="tf-group">
        {(TIMEFRAMES as Timeframe[]).map((tf) => (
          <button
            key={tf}
            className={`tf-btn ${timeframe === tf ? 'active' : ''}`}
            onClick={() => onTimeframeChange(tf)}
          >
            {tf}
          </button>
        ))}
      </div>
    </div>
  )
}
