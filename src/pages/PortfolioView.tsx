import { useState, useEffect, useMemo, type CSSProperties } from 'react'
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as LineTooltip,
  ReferenceLine,
  BarChart,
  Bar,
  Area,
  AreaChart,
} from 'recharts'
import { HoldingModal } from '../components/HoldingModal'
import { TradeModal } from '../components/TradeModal'
import { EmptyState } from '../components/EmptyState'
import { api } from '../lib/api'
import { fetchThbRate, fmtCurrency as fmt } from '../lib/formatters'
import { CHART_COLORS as COLORS } from '../lib/constants'
import { ArrowLeftRight, Pencil, X } from 'lucide-react'
import type { Holding, WatchlistFolder } from '../types/db'
import type { HistoryRange } from '../types/api'
import { usePriceHistory } from '../hooks/useMarketQueries'
import { buildPortfolioSeries, type SeriesHolding } from '../lib/portfolioHistory'

/** a holding with live price, value and P&L worked out, as the portfolio views show it */
export interface EnrichedHolding extends Holding {
  currentValue: number
  livePrice: number
  profitLoss: number
  profitLossPct: number
  costBasis: number
  pct: number
}

function fmtK(val: number, symb: string) {
  if (Math.abs(val) >= 1000) return symb + (val / 1000).toFixed(1) + 'k'
  return symb + val.toFixed(0)
}

const ROW_BTN_STYLE: CSSProperties = {
  padding: '6px 12px',
  borderRadius: 8,
  cursor: 'pointer',
  background: 'var(--surface-2)',
  border: '1px solid var(--border-md)',
  color: 'var(--muted)',
  fontSize: 'var(--fs-sm)',
  fontWeight: 600,
  fontFamily: 'var(--font-body), sans-serif',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
}

interface AssetRowProps {
  holding: EnrichedHolding
  color: string
  currency: string
  thbRate: number
  onTrade?: () => void
  onEdit?: () => void
  onDelete?: () => void
}

export function AssetRow({
  holding: h,
  color,
  currency,
  thbRate,
  onTrade,
  onEdit,
  onDelete,
}: AssetRowProps) {
  const [open, setOpen] = useState(false)
  const pnlColor = h.profitLoss >= 0 ? 'var(--green)' : 'var(--red)'
  const colStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    alignItems: 'flex-end',
  }
  const microLabel: CSSProperties = {
    fontSize: 'var(--fs-2xs)',
    color: 'var(--faint)',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '.05em',
  }

  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          padding: '14px 20px',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'left',
          font: 'inherit',
          color: 'inherit',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flexShrink: 0 }}>
          <span
            style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: color }}
          />
          <span className="font-mono font-bold" style={{ whiteSpace: 'nowrap' }}>
            {h.ticker}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, minWidth: 0 }}>
          <div style={colStyle}>
            <span style={microLabel}>Value</span>
            <span
              className="font-mono"
              style={{ fontWeight: 700, fontSize: 'var(--fs-md)', whiteSpace: 'nowrap' }}
            >
              {fmt(h.currentValue, currency, thbRate)}
            </span>
          </div>
          <div style={colStyle}>
            <span style={microLabel}>P&amp;L</span>
            <span
              className="font-mono"
              style={{
                fontWeight: 600,
                fontSize: 'var(--fs-md)',
                color: pnlColor,
                whiteSpace: 'nowrap',
              }}
            >
              {h.profitLoss >= 0 ? '+' : '-'}
              {fmt(Math.abs(h.profitLoss), currency, thbRate)}
            </span>
          </div>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--faint)', flexShrink: 0 }}>
            {open ? '▲' : '▼'}
          </span>
        </div>
      </button>

      {open && (
        <div style={{ padding: '2px 20px 18px', display: 'grid', gap: 12 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
              gap: 12,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 'var(--fs-2xs)',
                  color: 'var(--faint)',
                  textTransform: 'uppercase',
                  letterSpacing: '.05em',
                }}
              >
                Shares
              </div>
              <div
                className="font-mono"
                style={{ fontSize: 'var(--fs-md)', color: 'var(--muted)' }}
              >
                {parseFloat(String(h.amount)).toLocaleString(undefined, {
                  maximumFractionDigits: 6,
                })}
              </div>
            </div>
            <div>
              <div
                style={{
                  fontSize: 'var(--fs-2xs)',
                  color: 'var(--faint)',
                  textTransform: 'uppercase',
                  letterSpacing: '.05em',
                }}
              >
                Avg Cost
              </div>
              <div className="font-mono" style={{ fontSize: 'var(--fs-md)' }}>
                {fmt(h.buy_price, currency, thbRate)}
              </div>
            </div>
            <div>
              <div
                style={{
                  fontSize: 'var(--fs-2xs)',
                  color: 'var(--faint)',
                  textTransform: 'uppercase',
                  letterSpacing: '.05em',
                }}
              >
                Live Price
              </div>
              <div className="font-mono" style={{ fontSize: 'var(--fs-md)' }}>
                {fmt(h.livePrice, currency, thbRate)}
              </div>
            </div>
            <div>
              <div
                style={{
                  fontSize: 'var(--fs-2xs)',
                  color: 'var(--faint)',
                  textTransform: 'uppercase',
                  letterSpacing: '.05em',
                }}
              >
                P&amp;L %
              </div>
              <div className="font-mono" style={{ fontSize: 'var(--fs-md)', color: pnlColor }}>
                {h.profitLossPct >= 0 ? '+' : ''}
                {h.profitLossPct.toFixed(2)}%
              </div>
            </div>
          </div>
          {(onTrade || onEdit || onDelete) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {onTrade && (
                <button className="trade-btn buy" onClick={onTrade}>
                  <ArrowLeftRight size={13} aria-hidden="true" /> Trade
                </button>
              )}
              {onEdit && (
                <button onClick={onEdit} title="Edit" style={ROW_BTN_STYLE}>
                  <Pencil size={13} aria-hidden="true" /> Edit
                </button>
              )}
              {onDelete && (
                <button onClick={onDelete} title="Remove" style={ROW_BTN_STYLE}>
                  <X size={13} aria-hidden="true" /> Remove
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function PieLegend({ data }: { data: { ticker: string; pct: number }[] }) {
  return (
    <div className="pie-legend">
      {data.map((entry, i) => (
        <div key={entry.ticker} className="pie-legend-item">
          <span className="pie-legend-dot" style={{ background: COLORS[i % COLORS.length] }} />
          <span className="pie-legend-ticker">{entry.ticker}</span>
          <span className="pie-legend-pct">{entry.pct.toFixed(1)}%</span>
        </div>
      ))}
    </div>
  )
}

const RANGES: HistoryRange[] = ['1D', '1W', '1M', '3M', '1Y']

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
// share of the annual dividend shown in each month (quarter-end heavy, like
// most US payers). Must sum to 1: the old weights summed to 1.12, so the bars
// added up to 112% of the annual total shown beside them.
const MONTHLY_WEIGHTS = [0.04, 0.04, 0.17, 0.04, 0.04, 0.17, 0.04, 0.04, 0.17, 0.04, 0.04, 0.17]

function buildDividendDisplay(
  holdings: Holding[],
  divData: Record<string, { dps: number; yield: number }> | null,
  currency: string,
  thbRate: number,
) {
  const applyRate = (v: number) => (currency === 'THB' ? v * thbRate : v)
  const s = currency === 'THB' ? '฿' : '$'
  const holdingDivs = holdings.map((h) => {
    const shares = parseFloat(String(h.amount)) || 0
    const dps = divData?.[h.ticker.toUpperCase()]?.dps ?? 0
    return { ticker: h.ticker, annual: shares * dps }
  })
  const totalAnnual = holdingDivs.reduce((s, d) => s + d.annual, 0)
  const costBasisTotal = holdings.reduce(
    (s, h) => s + (parseFloat(String(h.amount)) || 0) * (parseFloat(String(h.buy_price)) || 0),
    0,
  )
  const monthData = MONTH_LABELS.map((m, i) => ({
    month: m,
    amount: applyRate(parseFloat((totalAnnual * MONTHLY_WEIGHTS[i]).toFixed(4))),
  }))
  const stockData = holdingDivs
    .filter((d) => d.annual > 0)
    .map((d) => ({
      ticker: d.ticker,
      annual: applyRate(parseFloat(d.annual.toFixed(4))),
      monthly: applyRate(parseFloat((d.annual / 12).toFixed(4))),
    }))
    .sort((a, b) => b.annual - a.annual)
  return {
    totalAnnual: applyRate(totalAnnual),
    monthly: applyRate(totalAnnual / 12),
    daily: applyRate(totalAnnual / 365),
    yieldPct: costBasisTotal > 0 ? (totalAnnual / costBasisTotal) * 100 : 0,
    monthData,
    stockData,
    symb: s,
  }
}

function RangeButton({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      style={{
        background: active ? 'var(--accent)' : 'transparent',
        border: 'none',
        padding: '5px 11px',
        fontSize: 'var(--fs-xs)',
        borderRadius: '6px',
        cursor: 'pointer',
        color: active ? '#fff' : 'var(--muted)',
        fontWeight: active ? '700' : '500',
        transition: 'all 0.15s',
        fontFamily: 'var(--font-body)',
        letterSpacing: '.03em',
      }}
    >
      {label}
    </button>
  )
}

function StatPill({
  label,
  value,
  highlight,
}: {
  label: string
  value: string
  highlight?: string
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span
        style={{
          fontSize: 'var(--fs-2xs)',
          fontWeight: 700,
          color: 'var(--faint)',
          textTransform: 'uppercase',
          letterSpacing: '.06em',
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: 'var(--fs-md)',
          fontFamily: 'var(--font-body)',
          fontWeight: 600,
          color: highlight || 'var(--text)',
        }}
      >
        {value}
      </span>
    </div>
  )
}

interface GrowthChartProps {
  costBasis: number
  currentValue: number
  /** current positions, priced at past closes to draw the line */
  positions: SeriesHolding[]
  /** profit already locked in by sales; hidden when unknown */
  realizedPnl?: number | null
  defaultCurrency: string
  thbRate: number
}

export function GrowthChart({
  costBasis,
  currentValue,
  positions,
  realizedPnl,
  defaultCurrency,
  thbRate,
}: GrowthChartProps) {
  const [range, setRange] = useState<HistoryRange>('1M')
  const [currency, setCurrency] = useState<string>(defaultCurrency || 'USD')
  const symb = currency === 'THB' ? '฿' : '$'
  const rate = currency === 'THB' ? thbRate : 1
  const tickers = [...new Set(positions.filter((p) => p.amount > 0).map((p) => p.ticker))]
    .map((t) => t.toUpperCase())
    .sort()
    .join(',')
  const history = usePriceHistory(tickers, range)
  // values come back in USD; convert so the line, axis and cost line agree
  const data = useMemo(
    () =>
      buildPortfolioSeries(positions, history.data, range).map((p) => ({
        ...p,
        value: p.value * rate,
      })),
    [positions, history.data, range, rate],
  )
  const pnl = currentValue - costBasis
  const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0
  const isUp = pnl >= 0
  const lineColor = isUp ? 'var(--green)' : 'var(--red)'
  const gradId = isUp ? 'growthGradGreen' : 'growthGradRed'
  const displayedCost = costBasis * rate
  // Postgres numerics can arrive as strings
  const realized = realizedPnl == null ? null : Number(realizedPnl)
  const realizedUp = (realized ?? 0) >= 0

  return (
    <div className="chart-card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          padding: '0 8px',
          marginBottom: 12,
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <p className="desc-title" style={{ marginBottom: 6 }}>
            Portfolio Growth
          </p>
          <div className="port-balance-row">
            <span className="price-value">{fmt(currentValue, currency, thbRate)}</span>
            <span className={`price-delta ${isUp ? 'up' : 'down'}`}>
              {isUp ? '▲' : '▼'} {fmt(Math.abs(pnl), currency, thbRate)} ({isUp ? '+' : ''}
              {pnlPct.toFixed(2)}%)
            </span>
          </div>
        </div>
        <div className="card-controls">
          <div className="currency-toggle">
            <button
              className={currency === 'USD' ? 'active' : ''}
              onClick={() => setCurrency('USD')}
            >
              USD
            </button>
            <button
              className={currency === 'THB' ? 'active' : ''}
              onClick={() => setCurrency('THB')}
            >
              THB
            </button>
          </div>
          <div
            style={{
              display: 'flex',
              gap: 2,
              background: 'var(--surface-2)',
              padding: 3,
              borderRadius: 8,
              border: '1px solid var(--border-md)',
            }}
          >
            {RANGES.map((r) => (
              <RangeButton key={r} label={r} active={range === r} onClick={() => setRange(r)} />
            ))}
          </div>
        </div>
      </div>
      <div
        style={{ display: 'flex', gap: 20, padding: '0 8px', marginBottom: 16, flexWrap: 'wrap' }}
      >
        <StatPill label="Cost Basis" value={fmt(costBasis, currency, thbRate)} />
        <StatPill
          label="Open P/L"
          value={`${isUp ? '+' : '-'}${fmt(Math.abs(pnl), currency, thbRate)}`}
          highlight={isUp ? 'var(--green)' : 'var(--red)'}
        />
        <StatPill
          label="Return"
          value={`${isUp ? '+' : ''}${pnlPct.toFixed(2)}%`}
          highlight={isUp ? 'var(--green)' : 'var(--red)'}
        />
        {realized != null && Number.isFinite(realized) && (
          <StatPill
            label="Realized P/L"
            value={`${realizedUp ? '+' : '-'}${fmt(Math.abs(realized), currency, thbRate)}`}
            highlight={realizedUp ? 'var(--green)' : 'var(--red)'}
          />
        )}
      </div>
      {data.length > 0 ? (
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={lineColor} stopOpacity={0.18} />
                <stop offset="95%" stopColor={lineColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 12, fill: 'var(--faint)', fontFamily: 'var(--font-body)' }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fontSize: 12, fill: 'var(--faint)', fontFamily: 'var(--font-body)' }}
              axisLine={false}
              tickLine={false}
              width={68}
              tickFormatter={(v) => fmtK(v, symb)}
              domain={['auto', 'auto']}
            />
            <LineTooltip
              formatter={(v) => [fmt((v as number) / rate, currency, thbRate), 'Portfolio Value']}
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border-md)',
                borderRadius: 8,
                fontSize: 'var(--fs-sm)',
              }}
            />
            <ReferenceLine
              y={displayedCost}
              stroke="var(--faint)"
              strokeDasharray="4 2"
              label={{
                value: 'Cost',
                fill: 'var(--faint)',
                fontSize: 'var(--fs-2xs)',
                fontFamily: 'var(--font-body)',
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={lineColor}
              strokeWidth={2.5}
              fill={`url(#${gradId})`}
              dot={false}
              activeDot={{ r: 5, fill: lineColor, strokeWidth: 0 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <div className="chart-empty">
          {!tickers
            ? 'Add holdings to see growth chart.'
            : history.isPending
              ? 'Loading price history…'
              : 'Price history is unavailable right now.'}
        </div>
      )}
      {data.length > 0 && (
        <p style={{ margin: '6px 8px 0', fontSize: 'var(--fs-2xs)', color: 'var(--faint)' }}>
          Current holdings valued at past closing prices.
        </p>
      )}
    </div>
  )
}

const DIV_VIEWS = ['Monthly', 'By Stock']

interface DividendChartProps {
  holdings: Holding[]
  defaultCurrency: string
  thbRate: number
}

export function DividendChart({ holdings, defaultCurrency, thbRate }: DividendChartProps) {
  const [view, setView] = useState('Monthly')
  const [currency, setCurrency] = useState<string>(defaultCurrency || 'USD')
  const [divData, setDivData] = useState<Record<string, { dps: number; yield: number }> | null>(
    null,
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const accentColor = 'var(--amber-2)'

  // fetch dividend data whenever the holdings list changes
  useEffect(() => {
    if (!holdings.length) return
    const tickers = [...new Set(holdings.map((h) => h.ticker.toUpperCase()))].join(',')
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    setError(null)
    api
      .dividends(tickers)
      .then((data) => {
        setDivData(data)
        setLoading(false)
      })
      .catch(() => {
        setError('Could not load dividend data.')
        setLoading(false)
      })
  }, [holdings])

  const div = useMemo(
    () => buildDividendDisplay(holdings, divData, currency, thbRate),
    [holdings, divData, currency, thbRate],
  )

  return (
    <div className="chart-card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          padding: '0 8px',
          marginBottom: 12,
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <p className="desc-title" style={{ marginBottom: 6 }}>
            Dividend Income
          </p>
          <div className="port-balance-row">
            <span className="price-value">
              {loading
                ? '—'
                : `${div.symb}${div.totalAnnual.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            </span>
            <span className="price-delta" style={{ color: 'var(--muted)' }}>
              / year
            </span>
          </div>
        </div>
        <div className="card-controls">
          <div className="currency-toggle">
            <button
              className={currency === 'USD' ? 'active' : ''}
              onClick={() => setCurrency('USD')}
            >
              USD
            </button>
            <button
              className={currency === 'THB' ? 'active' : ''}
              onClick={() => setCurrency('THB')}
            >
              THB
            </button>
          </div>
          <div
            style={{
              display: 'flex',
              gap: 2,
              background: 'var(--surface-2)',
              padding: 3,
              borderRadius: 8,
              border: '1px solid var(--border-md)',
            }}
          >
            {DIV_VIEWS.map((v) => (
              <RangeButton key={v} label={v} active={view === v} onClick={() => setView(v)} />
            ))}
          </div>
        </div>
      </div>
      <div
        style={{ display: 'flex', gap: 20, padding: '0 8px', marginBottom: 16, flexWrap: 'wrap' }}
      >
        <StatPill
          label="Monthly"
          value={
            loading
              ? '—'
              : `${div.symb}${div.monthly.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          }
          highlight={accentColor}
        />
        <StatPill
          label="Daily"
          value={
            loading
              ? '—'
              : `${div.symb}${div.daily.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          }
        />
        <StatPill label="Yield" value={loading ? '—' : `${div.yieldPct.toFixed(2)}%`} />
      </div>
      {loading && <div className="chart-empty">Loading dividend data…</div>}
      {error && (
        <div className="chart-empty" style={{ color: 'var(--red)' }}>
          {error}
        </div>
      )}
      {!loading && !error && holdings.length > 0 ? (
        <ResponsiveContainer width="100%" height={200}>
          {view === 'Monthly' ? (
            <BarChart data={div.monthData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="divBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accentColor} stopOpacity={1} />
                  <stop offset="100%" stopColor={accentColor} stopOpacity={0.6} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 12, fill: 'var(--faint)', fontFamily: 'var(--font-body)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: 'var(--faint)', fontFamily: 'var(--font-body)' }}
                axisLine={false}
                tickLine={false}
                width={60}
                tickFormatter={(v) =>
                  div.symb + (v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(0))
                }
              />
              <LineTooltip
                formatter={(v) => [
                  `${div.symb}${(v as number).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                  'Dividend',
                ]}
                contentStyle={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border-md)',
                  borderRadius: 8,
                  fontSize: 'var(--fs-sm)',
                }}
              />
              <Bar dataKey="amount" fill="url(#divBarGrad)" radius={[4, 4, 0, 0]} maxBarSize={32} />
            </BarChart>
          ) : (
            <BarChart
              data={div.stockData}
              layout="vertical"
              margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 12, fill: 'var(--faint)', fontFamily: 'var(--font-body)' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) =>
                  div.symb + (v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(0))
                }
              />
              <YAxis
                type="category"
                dataKey="ticker"
                tick={{
                  fontSize: 13,
                  fill: 'var(--muted)',
                  fontFamily: 'var(--font-body)',
                  fontWeight: 600,
                }}
                axisLine={false}
                tickLine={false}
                width={52}
              />
              <LineTooltip
                formatter={(v, key) => [
                  `${div.symb}${(v as number).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                  key === 'annual' ? 'Annual' : 'Monthly',
                ]}
                contentStyle={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border-md)',
                  borderRadius: 8,
                  fontSize: 'var(--fs-sm)',
                }}
              />
              <Bar
                dataKey="annual"
                fill={accentColor}
                radius={[0, 4, 4, 0]}
                maxBarSize={22}
                name="annual"
              />
              <Bar
                dataKey="monthly"
                fill={accentColor}
                fillOpacity={0.35}
                radius={[0, 4, 4, 0]}
                maxBarSize={22}
                name="monthly"
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      ) : (
        !loading &&
        !error && <div className="chart-empty">Add holdings to see dividend income.</div>
      )}
    </div>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────────

interface PortfolioViewProps {
  activePortfolioId: number | null
  holdings: Holding[]
  livePrices: Record<string, number>
  loadingHoldings: boolean
  marketFolders: WatchlistFolder[]
  saveHolding: (
    id: number | null | undefined,
    ticker: string,
    amount: number,
    buyPrice: number,
    realized?: number,
  ) => void
  /** the portfolio's realized P/L; undefined before the DB column exists */
  realizedPnl?: number | null
  removeHolding: (id: number) => void
  openConfirmModal: (title: string, message: string, onConfirm: () => void) => void
}

export function PortfolioView({
  activePortfolioId,
  holdings,
  livePrices,
  loadingHoldings,
  marketFolders,
  saveHolding,
  realizedPnl,
  removeHolding,
  openConfirmModal,
}: PortfolioViewProps) {
  const [modalOpen, setModalOpen] = useState(false)
  const [editingObj, setEditingObj] = useState<Holding | null>(null)
  const [tradeObj, setTradeObj] = useState<{ holding: Holding } | null>(null)
  const [tradeModalOpen, setTradeModalOpen] = useState(false)
  const [currency, setCurrency] = useState('USD')
  const [thbRate, setThbRate] = useState(34.5)

  useEffect(() => {
    fetchThbRate().then(setThbRate)
  }, [])

  const handleOpenModal = (holding: Holding | null = null) => {
    setEditingObj(holding)
    setModalOpen(true)
  }
  const handleDelete = (id: number, ticker: string) =>
    openConfirmModal('Delete Holding', `Remove ${ticker} from this folder?`, () =>
      removeHolding(id),
    )
  const handleOpenTrade = (holding: Holding) => {
    setTradeObj({ holding })
    setTradeModalOpen(true)
  }

  if (!activePortfolioId) return <EmptyState loading={loadingHoldings} />
  if (loadingHoldings) return <div className="chart-empty">Loading portfolio data...</div>

  const pieData = holdings
    .map((h) => {
      const amount = parseFloat(String(h.amount)) || 0
      const buyPrice = parseFloat(String(h.buy_price)) || 0
      const raw =
        livePrices?.[h.ticker] ??
        livePrices?.[h.ticker?.toUpperCase()] ??
        livePrices?.[h.ticker?.toLowerCase()]
      const livePrice = raw !== undefined ? parseFloat(String(raw)) : buyPrice
      const currentValue = amount * livePrice
      const costBasis = amount * buyPrice
      const profitLoss = currentValue - costBasis
      const profitLossPct = costBasis > 0 ? (profitLoss / costBasis) * 100 : 0
      return { ...h, currentValue, livePrice, profitLoss, profitLossPct, costBasis }
    })
    .sort((a, b) => b.currentValue - a.currentValue)

  const totalPortfolioValue = pieData.reduce((sum, h) => sum + h.currentValue, 0)
  const totalCostBasis = pieData.reduce((sum, h) => sum + h.costBasis, 0)

  const pieDataWithPct = pieData.map((h) => ({
    ...h,
    pct: totalPortfolioValue > 0 ? (h.currentValue / totalPortfolioValue) * 100 : 0,
  }))

  const positions = pieData.map((h) => ({
    ticker: h.ticker,
    amount: parseFloat(String(h.amount)) || 0,
    fallbackPrice: h.livePrice,
  }))

  const totalPnL = totalPortfolioValue - totalCostBasis
  const totalPnLPct = totalCostBasis > 0 ? (totalPnL / totalCostBasis) * 100 : 0

  return (
    <>
      <HoldingModal
        isOpen={modalOpen}
        holding={editingObj}
        marketFolders={marketFolders}
        onClose={() => setModalOpen(false)}
        onSave={saveHolding}
      />

      <TradeModal
        isOpen={tradeModalOpen}
        holding={tradeObj?.holding}
        livePrice={tradeObj?.holding ? (livePrices?.[tradeObj.holding.ticker] ?? null) : null}
        onClose={() => {
          setTradeModalOpen(false)
          setTradeObj(null)
        }}
        onSave={saveHolding}
      />

      {/* Header */}
      <div className="portfolio-header">
        <div>
          <h2 className="port-title">Total Balance</h2>
          <div className="port-balance-row">
            <span className="price-value">{fmt(totalPortfolioValue, currency, thbRate)}</span>
            <span className={`price-delta ${totalPnL >= 0 ? 'up' : 'down'}`}>
              {totalPnL >= 0 ? '▲' : '▼'} {fmt(Math.abs(totalPnL), currency, thbRate)} (
              {totalPnLPct >= 0 ? '+' : ''}
              {Math.abs(totalPnLPct).toFixed(2)}%)
            </span>
          </div>
        </div>
        <div className="port-header-actions">
          <div className="currency-toggle">
            <button
              className={currency === 'USD' ? 'active' : ''}
              onClick={() => setCurrency('USD')}
            >
              USD
            </button>
            <button
              className={currency === 'THB' ? 'active' : ''}
              onClick={() => setCurrency('THB')}
            >
              THB
            </button>
          </div>
          <button
            className="btn-primary"
            style={{ width: 'auto' }}
            onClick={() => handleOpenModal()}
          >
            + Add Holding
          </button>
        </div>
      </div>

      {/* Allocation + table */}
      <div className="portfolio-grid">
        <div className="chart-card port-chart">
          <h3 className="desc-title">Asset Allocation</h3>
          {pieDataWithPct.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={pieDataWithPct}
                    dataKey="currentValue"
                    nameKey="ticker"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {pieDataWithPct.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip
                    formatter={(v, name) => [fmt(v as number, currency, thbRate), name]}
                    contentStyle={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border-md)',
                      borderRadius: 8,
                      fontSize: 'var(--fs-sm)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <PieLegend data={pieDataWithPct} />
            </>
          ) : (
            <div className="chart-empty">No assets to display.</div>
          )}
        </div>

        {/* holdings list — click a row to expand shares/cost/live price/actions */}
        <div className="chart-card port-table-container">
          <h3 className="desc-title">Your Assets</h3>
          <div style={{ display: 'grid' }}>
            {pieDataWithPct.length === 0 && (
              <div style={{ textAlign: 'center', padding: '20px', color: 'var(--muted)' }}>
                No holdings yet.
              </div>
            )}
            {pieDataWithPct.map((h, idx) => (
              <AssetRow
                key={h.id}
                holding={h}
                color={COLORS[idx % COLORS.length]}
                currency={currency}
                thbRate={thbRate}
                onTrade={() => handleOpenTrade(h)}
                onEdit={() => handleOpenModal(h)}
                onDelete={() => handleDelete(h.id, h.ticker)}
              />
            ))}
            {pieDataWithPct.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '14px 20px 18px',
                  borderTop: '2px solid var(--border-md)',
                  marginTop: 4,
                }}
              >
                <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 700, color: 'var(--text)' }}>
                  Total
                </span>
                <div style={{ display: 'flex', gap: 16, alignItems: 'baseline' }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-body)',
                      fontWeight: 800,
                      fontSize: 'var(--fs-md)',
                      color: 'var(--text)',
                    }}
                  >
                    {fmt(totalPortfolioValue, currency, thbRate)}
                  </span>
                  <span
                    style={{
                      fontFamily: 'var(--font-body)',
                      fontWeight: 700,
                      fontSize: 'var(--fs-md)',
                      color: totalPnL >= 0 ? 'var(--green)' : 'var(--red)',
                    }}
                  >
                    {totalPnL >= 0 ? '+' : '-'}
                    {fmt(Math.abs(totalPnL), currency, thbRate)} ({totalPnLPct >= 0 ? '+' : ''}
                    {Math.abs(totalPnLPct).toFixed(2)}%)
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <GrowthChart
        costBasis={totalCostBasis}
        currentValue={totalPortfolioValue}
        positions={positions}
        realizedPnl={realizedPnl}
        defaultCurrency={currency}
        thbRate={thbRate}
      />
      <DividendChart holdings={holdings} defaultCurrency={currency} thbRate={thbRate} />
    </>
  )
}
