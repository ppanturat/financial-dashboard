/** text, links and small helpers for the notification bell and price alerts */
import { profilePath, stockPath } from '../../app/routes'
import type { AppNotification } from '../../types/db'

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

/** whole days from today (local) to a YYYY-MM-DD date; negative if past */
export function daysUntil(isoDate: string, now = new Date()) {
  const [y, m, d] = isoDate.split('-').map(Number)
  const target = Date.UTC(y, m - 1, d)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target - today) / 86_400_000)
}

/** "today", "tomorrow", "in 3 days", "on Jan 28" (for past or far dates) */
export function earningsWhen(isoDate: string, now = new Date()) {
  const n = daysUntil(isoDate, now)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n > 1 && n <= 14) return `in ${n} days`
  const [y, m, d] = isoDate.split('-').map(Number)
  return `on ${new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
}

/** notification types a user can mute, in the order the settings list shows them */
export const MUTABLE_TYPES = [
  { type: 'follow_request', label: 'Follow requests' },
  { type: 'follow_accepted', label: 'Accepted follows' },
  { type: 'friend_trade', label: "Friends' trades" },
  { type: 'earnings', label: 'Earnings reminders', hint: 'Stocks you watch or hold, a week ahead' },
  { type: 'price_alert', label: 'Price alerts' },
] as const

/** reminders are made for reports within this many days */
export const EARNINGS_WINDOW_DAYS = 7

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
    case 'earnings':
      return {
        who: d.ticker ?? '',
        text: `reports earnings ${d.date ? earningsWhen(d.date) : 'soon'}`,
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
    case 'earnings':
      return stockPath(n.data.ticker)
    default:
      return null
  }
}

/** "above" when the target is at or over the current price, else "below" */
export function directionFor(target: number, current: number | null | undefined) {
  return current != null && target < current ? 'below' : 'above'
}
