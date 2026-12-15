// social activity feed — buy/sell/portfolio activity from people you follow
import { useState, useEffect, type CSSProperties } from 'react'
import { api } from '../../lib/api'
import { Avatar } from '../../components/ui/Avatar'
import { Folder, Users } from 'lucide-react'
import type { Holding, PortfolioFolder, Profile } from '../../types/db'
import type { useSocial } from './useSocial'
import { alpha } from '../../lib/theme'

interface TradeItem {
  id: string
  type: 'trade'
  action: 'buy' | 'sell'
  user: Profile
  folder: PortfolioFolder
  ticker: string
  shares: number
  avgCost: number
  livePrice: number
  value: number
  pnl: number
  pnlPct: number
  createdAt: string | null
}

interface PortfolioItem {
  id: string
  type: 'portfolio'
  user: Profile
  folder: PortfolioFolder
  holdingCount: number
  createdAt: string | null
}

type ActivityItem = TradeItem | PortfolioItem

function fmtUSD(val: string | number | null | undefined) {
  const n = parseFloat(String(val)) || 0
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function timeAgo(raw: string | null | undefined) {
  if (!raw) return '—'
  const d = new Date(raw)
  if (isNaN(d.getTime())) return '—'
  const diff = Date.now() - d.getTime()
  const m = Math.floor(diff / 60000)
  const h = Math.floor(diff / 3600000)
  const dy = Math.floor(diff / 86400000)
  if (m < 2) return 'Just now'
  if (m < 60) return `${m}m ago`
  if (h < 24) return `${h}h ago`
  if (dy < 7) return `${dy}d ago`
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// infers buy vs sell from amount: >0 = buy (still held), 0 = sold (fully exited).
// folder-level items show as "opened portfolio".
function buildActivityItems(
  followedUsers: Profile[],
  feed: PortfolioFolder[],
  feedHoldings: Holding[],
  livePrices: Record<string, number>,
): ActivityItem[] {
  const items: ActivityItem[] = []

  for (const holding of feedHoldings) {
    const folder = feed.find((f) => f.id === holding.folder_id)
    if (!folder) continue
    const user = followedUsers.find((u) => u.id === folder.user_id)
    if (!user) continue

    const shares = parseFloat(String(holding.amount)) || 0
    const avgCost = parseFloat(String(holding.buy_price)) || 0
    const livePrice = livePrices[holding.ticker] ?? avgCost
    const value = shares * livePrice
    const costBasis = shares * avgCost
    const pnl = value - costBasis
    const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0
    const isSold = shares === 0

    items.push({
      id: `${holding.id}`,
      type: 'trade',
      action: isSold ? 'sell' : 'buy',
      user,
      folder,
      ticker: holding.ticker,
      shares,
      avgCost,
      livePrice,
      value,
      pnl,
      pnlPct,
      createdAt: holding.created_at,
    })
  }

  for (const folder of feed) {
    const user = followedUsers.find((u) => u.id === folder.user_id)
    if (!user) continue
    const folderHoldings = feedHoldings.filter((h) => h.folder_id === folder.id)
    items.push({
      id: `folder-${folder.id}`,
      type: 'portfolio',
      user,
      folder,
      holdingCount: folderHoldings.length,
      createdAt: folder.created_at,
    })
  }

  items.sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
  return items
}

// ── Activity Cards ─────────────────────────────────────────────────────────────
function TradeCard({ item }: { item: TradeItem }) {
  const isBuy = item.action === 'buy'
  const accent = isBuy ? 'var(--green)' : 'var(--red)'
  const bgAccent = isBuy ? 'var(--green-bg)' : 'var(--red-bg)'
  const isPnlPos = item.pnl >= 0

  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderLeft: `3px solid ${accent}`,
        borderRadius: 12,
        padding: '14px 16px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: 12,
        transition: 'box-shadow .15s',
      }}
    >
      <Avatar
        name={item.user.name || item.user.username}
        avatarUrl={item.user.avatar_url}
        size={36}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Action headline */}
        <div
          style={{
            fontSize: 'var(--fs-md)',
            color: 'var(--text)',
            lineHeight: 1.55,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 4,
            alignItems: 'center',
          }}
        >
          <strong style={{ fontWeight: 700 }}>{item.user.name || item.user.username}</strong>
          <span
            style={{
              fontSize: 'var(--fs-xs)',
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: 99,
              background: bgAccent,
              color: accent,
              border: `1px solid ${alpha(accent, '33')}`,
            }}
          >
            {isBuy ? '↑ BOUGHT' : '↓ SOLD'}
          </span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontWeight: 700,
              background: 'var(--surface-2)',
              border: '1px solid var(--border-md)',
              borderRadius: 5,
              padding: '1px 7px',
              fontSize: 'var(--fs-sm)',
            }}
          >
            {item.ticker}
          </span>
        </div>

        {/* Trade details */}
        <div
          style={{ display: 'flex', gap: 14, marginTop: 7, flexWrap: 'wrap', alignItems: 'center' }}
        >
          {isBuy && item.shares > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span
                style={{
                  fontSize: 'var(--fs-2xs)',
                  color: 'var(--faint)',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '.05em',
                }}
              >
                Shares
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--fs-sm)',
                  fontWeight: 700,
                }}
              >
                {item.shares.toFixed(4)}
              </span>
            </div>
          )}
          {isBuy && item.value > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span
                style={{
                  fontSize: 'var(--fs-2xs)',
                  color: 'var(--faint)',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '.05em',
                }}
              >
                Position Value
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--fs-sm)',
                  fontWeight: 700,
                }}
              >
                {fmtUSD(item.value)}
              </span>
            </div>
          )}
          {isBuy && item.shares > 0 && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span
                  style={{
                    fontSize: 'var(--fs-2xs)',
                    color: 'var(--faint)',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '.05em',
                  }}
                >
                  Live Price
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontSize: 'var(--fs-sm)',
                    fontWeight: 700,
                  }}
                >
                  {fmtUSD(item.livePrice)}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span
                  style={{
                    fontSize: 'var(--fs-2xs)',
                    color: 'var(--faint)',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '.05em',
                  }}
                >
                  P&amp;L
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontSize: 'var(--fs-sm)',
                    fontWeight: 700,
                    color: isPnlPos ? 'var(--green)' : 'var(--red)',
                  }}
                >
                  {isPnlPos ? '+' : ''}
                  {fmtUSD(item.pnl)} ({isPnlPos ? '+' : ''}
                  {item.pnlPct.toFixed(2)}%)
                </span>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--faint)', marginTop: 6 }}>
          {item.folder.name} · {timeAgo(item.createdAt)}
        </div>
      </div>

      {/* price at time of trade */}
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--fs-md)',
            fontWeight: 700,
          }}
        >
          {fmtUSD(item.avgCost)}
        </div>
        <div style={{ fontSize: 'var(--fs-2xs)', color: 'var(--faint)', marginTop: 2 }}>
          {isBuy ? 'bought at' : 'sold at'}
        </div>
      </div>
    </div>
  )
}

function PortfolioCard({ item }: { item: PortfolioItem }) {
  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderLeft: '3px solid var(--accent)',
        borderRadius: 12,
        padding: '14px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <Avatar
        name={item.user.name || item.user.username}
        avatarUrl={item.user.avatar_url}
        size={36}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 'var(--fs-md)',
            color: 'var(--text)',
            lineHeight: 1.5,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 4,
            alignItems: 'center',
          }}
        >
          <strong style={{ fontWeight: 700 }}>{item.user.name || item.user.username}</strong>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--muted)' }}>
            opened a public portfolio
          </span>
          <span
            style={{
              fontWeight: 700,
              background: 'var(--surface-2)',
              border: '1px solid var(--border-md)',
              borderRadius: 5,
              padding: '1px 7px',
              fontSize: 'var(--fs-sm)',
            }}
          >
            "{item.folder.name}"
          </span>
        </div>
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--faint)', marginTop: 4 }}>
          {item.holdingCount} holding{item.holdingCount !== 1 ? 's' : ''} ·{' '}
          {timeAgo(item.createdAt)}
        </div>
      </div>
      <Folder size={20} color="var(--muted)" style={{ flexShrink: 0 }} aria-hidden="true" />
    </div>
  )
}

function EmptyFeed({ followedCount }: { followedCount: number }) {
  return (
    <div style={{ textAlign: 'center', padding: '56px 20px', color: 'var(--faint)' }}>
      <div style={{ marginBottom: 14 }}>
        <Users size={40} strokeWidth={1.5} aria-hidden="true" />
      </div>
      {followedCount === 0 ? (
        <>
          <div
            style={{
              fontSize: 'var(--fs-lg)',
              fontWeight: 700,
              color: 'var(--muted)',
              marginBottom: 6,
            }}
          >
            No one followed yet
          </div>
          <div style={{ fontSize: 'var(--fs-md)' }}>
            Follow investors above to see their trades here.
          </div>
        </>
      ) : (
        <>
          <div
            style={{
              fontSize: 'var(--fs-lg)',
              fontWeight: 700,
              color: 'var(--muted)',
              marginBottom: 6,
            }}
          >
            No activity yet
          </div>
          <div style={{ fontSize: 'var(--fs-md)' }}>
            Investors you follow haven't shared any public portfolios yet.
          </div>
        </>
      )}
    </div>
  )
}

// ── Skeleton loader ────────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 12,
        padding: '14px 16px',
        display: 'flex',
        gap: 12,
      }}
    >
      <div
        className="skeleton"
        style={{ width: 36, height: 36, borderRadius: '50%', flexShrink: 0 }}
      />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="skeleton" style={{ width: '55%', height: 13, borderRadius: 4 }} />
        <div className="skeleton" style={{ width: '35%', height: 11, borderRadius: 4 }} />
        <div className="skeleton" style={{ width: '45%', height: 11, borderRadius: 4 }} />
      </div>
    </div>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────────
type SocialState = Pick<ReturnType<typeof useSocial>, 'followedUsers' | 'feed' | 'feedHoldings'>

export function NetworkFeed({ social }: { social: SocialState }) {
  const [livePrices, setLivePrices] = useState<Record<string, number>>({})
  const [loadingPrices, setLoadingPrices] = useState(false)
  const [filterType, setFilterType] = useState<'all' | 'buy' | 'sell'>('all')

  const { followedUsers = [], feed = [], feedHoldings = [] } = social
  const feedTickersKey = [...new Set(feedHoldings.map((h) => h.ticker))].join(',')

  useEffect(() => {
    if (!feedTickersKey) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingPrices(true)
    api
      .bulkPrices(feedTickersKey)
      .then((d) => {
        setLivePrices(d)
        setLoadingPrices(false)
      })
      .catch(() => setLoadingPrices(false))
  }, [feedTickersKey])

  const allItems = buildActivityItems(followedUsers, feed, feedHoldings, livePrices)

  const items =
    filterType === 'all'
      ? allItems
      : filterType === 'buy'
        ? allItems.filter((i) => i.type === 'trade' && i.action === 'buy')
        : filterType === 'sell'
          ? allItems.filter((i) => i.type === 'trade' && i.action === 'sell')
          : allItems

  const buyCount = allItems.filter((i) => i.type === 'trade' && i.action === 'buy').length
  const sellCount = allItems.filter((i) => i.type === 'trade' && i.action === 'sell').length

  const filterBtnStyle = (active: boolean): CSSProperties => ({
    padding: '6px 14px',
    borderRadius: 8,
    border: 'none',
    cursor: 'pointer',
    fontSize: 'var(--fs-sm)',
    fontWeight: 600,
    fontFamily: 'var(--font-body),sans-serif',
    transition: 'all .15s',
    background: active ? 'var(--accent)' : 'var(--surface-2)',
    color: active ? '#fff' : 'var(--muted)',
    outline: active ? 'none' : '1px solid var(--border-md)',
  })

  return (
    <div style={{ paddingBottom: 48 }}>
      {/* Header */}
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ margin: 0, fontSize: 'var(--fs-xl)', fontWeight: 800, color: 'var(--text)' }}>
          Network Feed
        </h2>
        <p style={{ margin: '3px 0 0', fontSize: 'var(--fs-sm)', color: 'var(--faint)' }}>
          {followedUsers.length > 0
            ? `Trades from ${followedUsers.length} investor${followedUsers.length > 1 ? 's' : ''} you follow`
            : 'Follow investors above to see their trades here'}
        </p>
      </div>

      {/* Filter bar */}
      {allItems.length > 0 && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          <button style={filterBtnStyle(filterType === 'all')} onClick={() => setFilterType('all')}>
            All ({allItems.length})
          </button>
          <button style={filterBtnStyle(filterType === 'buy')} onClick={() => setFilterType('buy')}>
            ↑ Buys ({buyCount})
          </button>
          <button
            style={filterBtnStyle(filterType === 'sell')}
            onClick={() => setFilterType('sell')}
          >
            ↓ Sells ({sellCount})
          </button>
        </div>
      )}

      {/* Loading skeletons */}
      {loadingPrices && allItems.length === 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loadingPrices && allItems.length === 0 && (
        <EmptyFeed followedCount={followedUsers.length} />
      )}

      {/* Feed */}
      {items.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.map((item) =>
            item.type === 'trade' ? (
              <TradeCard key={item.id} item={item} />
            ) : (
              <PortfolioCard key={item.id} item={item} />
            ),
          )}
        </div>
      )}

      {/* Filtered empty */}
      {!loadingPrices && allItems.length > 0 && items.length === 0 && (
        <div
          style={{
            textAlign: 'center',
            padding: '32px 20px',
            color: 'var(--faint)',
            fontSize: 'var(--fs-md)',
          }}
        >
          No {filterType} activity found.
        </div>
      )}
    </div>
  )
}
