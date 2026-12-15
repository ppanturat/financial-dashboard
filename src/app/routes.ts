/**
 * URL <-> tab mapping. The app keeps its own state for folders and modals;
 * only the active tab and the active market ticker live in the URL, so they
 * can be linked to and the browser back/forward buttons move between them.
 *
 *   /               Market view (first ticker of the first folder)
 *   /stock/:ticker  Market view for one ticker, e.g. /stock/NVDA
 *   /portfolio      Portfolio
 *   /network        Network (social)
 *   /u/:username    Network, showing a followed investor's public portfolio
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
  /** username (or id, for profiles without one) from /u/:username */
  profile: string | null
  known: boolean
}

export function parseRoute(pathname: string): ParsedRoute {
  const path = pathname.replace(/\/+$/, '') || '/'
  const unknown: ParsedRoute = { tab: 'market', ticker: null, profile: null, known: false }
  if (path === '/') return { tab: 'market', ticker: null, profile: null, known: true }

  const stock = path.match(/^\/stock\/([^/]+)$/)
  if (stock) {
    const ticker = decodeURIComponent(stock[1]).trim().toUpperCase()
    return ticker ? { tab: 'market', ticker, profile: null, known: true } : unknown
  }

  const user = path.match(/^\/u\/([^/]+)$/)
  if (user) {
    const profile = decodeURIComponent(user[1]).trim()
    return profile ? { tab: 'social', ticker: null, profile, known: true } : unknown
  }

  for (const [tab, tabPath] of Object.entries(TAB_PATHS)) {
    if (path === tabPath) return { tab: tab as Tab, ticker: null, profile: null, known: true }
  }
  return unknown
}

export function stockPath(ticker: string | null | undefined): string {
  return ticker ? `/stock/${encodeURIComponent(ticker)}` : '/'
}

export function tabPath(tab: Tab, marketTicker?: string | null): string {
  return tab === 'market' ? stockPath(marketTicker) : TAB_PATHS[tab]
}

export interface ProfileLike {
  id: string
  username?: string | null
}

/** /u/<username>, or /u/<id> for a profile that has no username */
export function profilePath(user: ProfileLike): string {
  return `/u/${encodeURIComponent(user.username || user.id)}`
}

/** true when `user` is the one a /u/<slug> URL points at (usernames ignore case) */
export function matchesProfile(user: ProfileLike, slug: string): boolean {
  const s = slug.toLowerCase()
  return (!!user.username && user.username.toLowerCase() === s) || user.id === slug
}
