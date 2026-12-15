/**
 * stock-specific news feed displayed beneath the stock chart. shows headline,
 * source, timestamp, and the summary provided by yfinance.
 * usage: <StockNewsFeed ticker="AAPL" />
 */
import { useStockNews } from '../hooks/useMarketQueries'
import { Star } from 'lucide-react'
import type { NewsItem } from '../types/api'

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatPublishedAt(raw: string | number | null | undefined) {
  if (!raw) return '—'
  let date
  if (typeof raw === 'number') {
    date = new Date(raw * 1000) // unix epoch seconds
  } else if (typeof raw === 'string') {
    date = new Date(raw)
  } else {
    return '—'
  }
  if (isNaN(date.getTime())) return '—'

  const now = Date.now()
  const diff = now - date.getTime()
  const mins = Math.floor(diff / 60000)
  const hrs = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (mins < 2) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  if (hrs < 24) return `${hrs}h ago`
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Returns a trusted-domain short label if the URL domain is recognisable. */
function resolveSource(source: string | null | undefined, url: string | null | undefined) {
  if (source && source.length > 1) return source
  if (!url) return 'Yahoo Finance'
  try {
    const host = new URL(url).hostname.replace('www.', '')
    const knownMap: Record<string, string> = {
      'bloomberg.com': 'Bloomberg',
      'reuters.com': 'Reuters',
      'wsj.com': 'WSJ',
      'ft.com': 'Financial Times',
      'cnbc.com': 'CNBC',
      'marketwatch.com': 'MarketWatch',
      'barrons.com': "Barron's",
      'forbes.com': 'Forbes',
      'seekingalpha.com': 'Seeking Alpha',
      'fool.com': 'Motley Fool',
      'investopedia.com': 'Investopedia',
      'techcrunch.com': 'TechCrunch',
      'businessinsider.com': 'Business Insider',
      'thestreet.com': 'The Street',
    }
    return knownMap[host] ?? host
  } catch {
    return 'Yahoo Finance'
  }
}

// ── Source badge ──────────────────────────────────────────────────────────────
function SourceBadge({ source }: { source: string }) {
  const credibleSources = new Set([
    'Bloomberg',
    'Reuters',
    'WSJ',
    'Financial Times',
    'CNBC',
    'MarketWatch',
    "Barron's",
    'Forbes',
    'AP',
    'AP News',
  ])
  const isCredible = credibleSources.has(source)
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 3,
        fontSize: 'var(--fs-2xs)',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
        color: isCredible ? 'var(--blue-strong)' : 'var(--text-3)',
        background: isCredible ? 'var(--blue-bg)' : 'var(--shade-4)',
        border: `1px solid ${isCredible ? 'var(--blue-border)' : 'var(--shade-8)'}`,
        borderRadius: 4,
        padding: '2px 6px',
      }}
    >
      {isCredible && <Star size={9} fill="currentColor" aria-hidden="true" />}
      {source}
    </span>
  )
}

// ── Single news card ──────────────────────────────────────────────────────────
function NewsCard({ item, isLast }: { item: NewsItem; isLast: boolean }) {
  const source = resolveSource(item.source, item.url)
  const time = formatPublishedAt(item.publishedAt)

  return (
    <article
      style={{
        padding: '14px 0',
        borderBottom: isLast ? 'none' : '1px solid var(--border)',
      }}
    >
      {/* Meta row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 6,
          flexWrap: 'wrap',
        }}
      >
        <SourceBadge source={source} />
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--faint)' }}>{time}</span>
      </div>

      {/* Headline */}
      <a
        href={item.url || '#'}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: 'block',
          fontSize: 'var(--fs-base)',
          fontWeight: 700,
          color: 'var(--text)',
          textDecoration: 'none',
          lineHeight: 1.4,
          marginBottom: item.summary ? 8 : 0,
        }}
        onMouseEnter={(e) => ((e.target as HTMLElement).style.color = 'var(--accent)')}
        onMouseLeave={(e) => ((e.target as HTMLElement).style.color = 'var(--text)')}
      >
        {item.title}
      </a>

      {/* Summary */}
      {item.summary && (
        <p
          style={{
            margin: 0,
            fontSize: 'var(--fs-md)',
            color: 'var(--text-3)',
            lineHeight: 1.6,
          }}
        >
          {item.summary}
        </p>
      )}
    </article>
  )
}

// ── Skeleton loader ───────────────────────────────────────────────────────────
function NewsSkeleton({ count = 4 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          style={{
            padding: '14px 0',
            borderBottom: i < count - 1 ? '1px solid var(--border)' : 'none',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <div className="skeleton" style={{ width: 70, height: 18, borderRadius: 4 }} />
            <div className="skeleton" style={{ width: 50, height: 18, borderRadius: 4 }} />
          </div>
          <div className="skeleton" style={{ width: '85%', height: 16, borderRadius: 4 }} />
          <div className="skeleton" style={{ width: '100%', height: 13, borderRadius: 4 }} />
          <div className="skeleton" style={{ width: '70%', height: 13, borderRadius: 4 }} />
        </div>
      ))}
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
export function StockNewsFeed({ ticker }: { ticker: string }) {
  const query = useStockNews(ticker)
  // the refresh button refetches in place; show the skeleton while it runs,
  // as before (and before any ticker is set, loading stays true)
  const loading = !ticker || query.isFetching
  const error = query.isError ? 'Could not load news.' : null
  const news = query.data?.news ?? []
  const load = () => query.refetch()

  return (
    <section
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--r)',
        padding: '16px 20px',
        marginTop: 16,
      }}
    >
      {/* Section header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 4,
        }}
      >
        <h3
          style={{ margin: 0, fontSize: 'var(--fs-base)', fontWeight: 700, color: 'var(--text)' }}
        >
          {ticker} · Latest News
        </h3>
        {!loading && (
          <button
            onClick={load}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              fontSize: 'var(--fs-xs)',
              color: 'var(--accent)',
              padding: '2px 6px',
              borderRadius: 4,
            }}
          >
            ↻ Refresh
          </button>
        )}
      </div>
      <p style={{ margin: '0 0 12px', fontSize: 'var(--fs-sm)', color: 'var(--faint)' }}>
        Pre-written summaries from source publishers.
      </p>

      {/* Content */}
      {loading && <NewsSkeleton count={4} />}

      {error && !loading && (
        <div
          style={{
            padding: '12px 16px',
            background: 'var(--red-bg)',
            border: '1px solid var(--red-border-strong)',
            borderRadius: 6,
            fontSize: 'var(--fs-md)',
            color: 'var(--red)',
          }}
        >
          {error}
        </div>
      )}

      {!loading && !error && news.length === 0 && (
        <p style={{ fontSize: 'var(--fs-md)', color: 'var(--faint)', margin: 0 }}>
          No recent news found for {ticker}.
        </p>
      )}

      {!loading && !error && news.length > 0 && (
        <div>
          {news.map((item, i) => (
            <NewsCard key={`${item.title}-${i}`} item={item} isLast={i === news.length - 1} />
          ))}
        </div>
      )}
    </section>
  )
}
