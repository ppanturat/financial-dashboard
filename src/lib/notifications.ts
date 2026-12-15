/** text, links and small helpers for the notification bell and price alerts */
import { profilePath, stockPath } from './routes'
import type { AppNotification } from '../types/db'

/** "now", "5m", "3h", "2d", then a short date */
export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

const money = (n: number | undefined) =>
  n == null ? '' : `$${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
const shares = (n: number | undefined) =>
  n == null ? '' : Number(n).toLocaleString(undefined, { maximumFractionDigits: 4 })

function actorName(n: AppNotification) {
  return n.actor?.name || (n.actor?.username ? `@${n.actor.username}` : 'Someone')
}

/** the sentence shown for a notification */
export function describe(n: AppNotification) {
  const who = actorName(n)
  const d = n.data
  switch (n.type) {
    case 'follow_request':
      return { who, text: 'wants to follow you' }
    case 'follow_accepted':
      return { who, text: 'accepted your follow request' }
    case 'friend_trade': {
      const verb = d.action === 'sell' ? 'sold' : 'bought'
      const at = d.price ? ` at ${money(d.price)}` : ''
      return { who, text: `${verb} ${shares(d.shares)} ${d.ticker}${at}` }
    }
    case 'price_alert':
      return {
        who: d.ticker ?? '',
        text: `is ${d.direction === 'below' ? 'below' : 'above'} ${money(d.target_price)} (now ${money(d.price)})`,
      }
    default:
      return { who: '', text: 'New notification' }
  }
}

/** where clicking a notification goes */
export function targetPath(n: AppNotification) {
  switch (n.type) {
    case 'follow_request':
      return '/network'
    case 'follow_accepted':
    case 'friend_trade':
      return n.actor ? profilePath(n.actor) : '/network'
    case 'price_alert':
      return stockPath(n.data.ticker)
    default:
      return null
  }
}

/** "above" when the target is at or over the current price, else "below" */
export function directionFor(target: number, current: number | null | undefined) {
  return current != null && target < current ? 'below' : 'above'
}
