import { useState, useEffect } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as ChartTooltip } from 'recharts'
import { bulkPricesQuery } from '../market/useMarketQueries'
import { fetchThbRate, fmtCurrency as fmt } from '../../lib/formatters'
import { CHART_COLORS as COLORS } from '../../lib/constants'
import { Avatar } from '../../components/ui/Avatar'
import { AssetRow, PieLegend, GrowthChart, DividendChart } from '../portfolio/PortfolioPage'
import type { Holding, PortfolioFolder, Profile } from '../../types/db'

const NO_PRICES: Record<string, number> = {}

interface UserPortfolioPageProps {
  user: Profile
  feed: PortfolioFolder[]
  feedHoldings: Holding[]
  onBack: () => void
}

export function UserPortfolioPage({ user, feed, feedHoldings, onBack }: UserPortfolioPageProps) {
  const [currency, setCurrency] = useState('USD')
  const [thbRate, setThbRate] = useState(34.5)

  const folders = feed.filter((f) => f.user_id === user.id)
  const holdings = feedHoldings.filter((h) => folders.some((f) => f.id === h.folder_id))
  const tickersKey = [...new Set(holdings.map((h) => h.ticker))].join(',')

  const prices = useQuery({
    ...bulkPricesQuery(tickersKey),
    enabled: tickersKey !== '',
    placeholderData: keepPreviousData,
  })
  const livePrices = prices.data ?? NO_PRICES
  const loading = tickersKey !== '' && prices.isPending

  useEffect(() => {
    fetchThbRate().then(setThbRate)
  }, [])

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

  const totalValue = pieData.reduce((sum, h) => sum + h.currentValue, 0)
  const totalCostBasis = pieData.reduce((sum, h) => sum + h.costBasis, 0)
  const totalPnL = totalValue - totalCostBasis
  const totalPnLPct = totalCostBasis > 0 ? (totalPnL / totalCostBasis) * 100 : 0

  const pieDataWithPct = pieData.map((h) => ({
    ...h,
    pct: totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0,
  }))

  return (
    <>
      <div className="portfolio-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            onClick={onBack}
            style={{
              padding: '8px 14px',
              borderRadius: 10,
              cursor: 'pointer',
              background: 'var(--surface-2)',
              border: '1px solid var(--border-md)',
              color: 'var(--text)',
              fontSize: 'var(--fs-md)',
              fontWeight: 600,
              fontFamily: 'var(--font-body), sans-serif',
              flexShrink: 0,
            }}
          >
            ← Back
          </button>
          <Avatar name={user.name || user.username} avatarUrl={user.avatar_url} size={40} />
          <div style={{ minWidth: 0 }}>
            <h2
              className="port-title"
              style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              {user.name || 'Investor'}
            </h2>
            <div className="port-balance-row">
              <span className="price-value">{fmt(totalValue, currency, thbRate)}</span>
              <span className={`price-delta ${totalPnL >= 0 ? 'up' : 'down'}`}>
                {totalPnL >= 0 ? '▲' : '▼'} {fmt(Math.abs(totalPnL), currency, thbRate)} (
                {totalPnLPct >= 0 ? '+' : ''}
                {Math.abs(totalPnLPct).toFixed(2)}%)
              </span>
            </div>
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
        </div>
      </div>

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
            <div
              style={{
                textAlign: 'center',
                padding: '30px 0',
                color: 'var(--muted)',
                fontSize: 'var(--fs-md)',
              }}
            >
              {loading ? 'Loading…' : 'No public holdings.'}
            </div>
          )}
        </div>

        <div className="chart-card port-table-container">
          <h3 className="desc-title">Holdings</h3>
          {folders.map((folder) => {
            const folderHoldings = pieDataWithPct.filter((h) => h.folder_id === folder.id)
            if (!folderHoldings.length) return null
            return (
              <div key={folder.id}>
                {folders.length > 1 && (
                  <div
                    style={{
                      padding: '10px 20px 4px',
                      fontSize: 'var(--fs-xs)',
                      fontWeight: 700,
                      color: 'var(--faint)',
                      textTransform: 'uppercase',
                      letterSpacing: '.05em',
                    }}
                  >
                    {folder.name}
                  </div>
                )}
                {folderHoldings.map((h) => (
                  <AssetRow
                    key={h.id}
                    holding={h}
                    color={COLORS[pieDataWithPct.indexOf(h) % COLORS.length]}
                    currency={currency}
                    thbRate={thbRate}
                  />
                ))}
              </div>
            )
          })}
          {pieDataWithPct.length === 0 && (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--muted)' }}>
              {loading ? 'Loading…' : 'No public holdings.'}
            </div>
          )}
        </div>
      </div>

      <GrowthChart
        costBasis={totalCostBasis}
        currentValue={totalValue}
        positions={pieDataWithPct.map((h) => ({
          ticker: h.ticker,
          amount: parseFloat(String(h.amount)) || 0,
          fallbackPrice: h.livePrice,
        }))}
        defaultCurrency={currency}
        thbRate={thbRate}
      />
      <DividendChart holdings={holdings} defaultCurrency={currency} thbRate={thbRate} />
    </>
  )
}
