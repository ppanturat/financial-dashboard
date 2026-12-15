/**
 * URL <-> tab mapping. The app keeps its own state for folders and modals;
 * only the active tab and the active market ticker live in the URL, so they
 * can be linked to and the browser back/forward buttons move between them.
 *
 *   /               Market view (first ticker of the first folder)
 *   /stock/:ticker  Market view for one ticker, e.g. /stock/NVDA
 *   /portfolio      Portfolio
 *   /network        Network (social)
 *   /news           News feed
 */

export type Tab = 'market' | 'portfolio' | 'social' | 'intelligence'

const TAB_PATHS: Record<Exclude<Tab, 'market'>, string> = {
  portfolio: '/portfolio',
  social: '/network',
  intelligence: '/news',
}

export interface ParsedRoute {
  tab: Tab
  ticker: string | null
  known: boolean
}

export function parseRoute(pathname: string): ParsedRoute {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return { tab: 'market', ticker: null, known: true }

  const stock = path.match(/^\/stock\/([^/]+)$/)
  if (stock) {
    const ticker = decodeURIComponent(stock[1]).trim().toUpperCase()
    return ticker
      ? { tab: 'market', ticker, known: true }
      : { tab: 'market', ticker: null, known: false }
  }

  for (const [tab, tabPath] of Object.entries(TAB_PATHS)) {
    if (path === tabPath) return { tab: tab as Tab, ticker: null, known: true }
  }
  return { tab: 'market', ticker: null, known: false }
}

export function stockPath(ticker: string | null | undefined): string {
  return ticker ? `/stock/${encodeURIComponent(ticker)}` : '/'
}

export function tabPath(tab: Tab, marketTicker?: string | null): string {
  return tab === 'market' ? stockPath(marketTicker) : TAB_PATHS[tab]
}
