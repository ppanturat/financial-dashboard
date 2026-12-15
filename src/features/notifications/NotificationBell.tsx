import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useNavigate } from 'react-router'
import {
  Bell,
  BellRing,
  CalendarClock,
  Check,
  ChevronLeft,
  Settings,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react'
import { useNotifications } from './useNotifications'
import { useNotificationSettings } from './useNotificationSettings'
import { describe, MUTABLE_TYPES, targetPath, timeAgo } from './notifications'
import type { AppNotification, FollowRequest } from '../../types/db'
import { Avatar } from '../../components/ui/Avatar'
import styles from './NotificationBell.module.css'

interface SocialLike {
  requests: FollowRequest[]
  respondToRequest: (id: number, status: 'accepted' | 'rejected') => Promise<void>
  reload: () => Promise<void>
}

/** notifications about a stock (not a person) show an icon instead of an avatar */
const isStockNote = (n: AppNotification) => n.type === 'price_alert' || n.type === 'earnings'

function TypeIcon({ n }: { n: AppNotification }) {
  if (n.type === 'earnings') return <CalendarClock size={20} aria-hidden="true" />
  if (n.type === 'price_alert')
    return n.data.direction === 'below' ? (
      <TrendingDown size={20} aria-hidden="true" />
    ) : (
      <TrendingUp size={20} aria-hidden="true" />
    )
  return <BellRing size={20} aria-hidden="true" />
}

function SmallIcon({ n }: { n: AppNotification }) {
  if (n.type === 'follow_request') return <UserPlus size={12} aria-hidden="true" />
  if (n.type === 'follow_accepted') return <UserCheck size={12} aria-hidden="true" />
  if (n.type === 'friend_trade')
    return n.data.action === 'sell' ? (
      <TrendingDown size={12} aria-hidden="true" />
    ) : (
      <TrendingUp size={12} aria-hidden="true" />
    )
  return null
}

/** bell button in the header, with a dropdown of recent notifications */
export function NotificationBell({
  session,
  social,
}: {
  session: Session | null
  social: SocialLike
}) {
  const {
    notifications,
    unreadCount,
    loading,
    unavailable,
    markRead,
    markAllRead,
    clearAll,
    refresh,
  } = useNotifications(session)
  const [open, setOpen] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const settings = useNotificationSettings(session)
  const wrapRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  // close on outside click and Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = () => {
    const next = !open
    setOpen(next)
    setShowSettings(false)
    if (next) {
      refresh()
      // new follows change what the Network tab shows; bring it up to date
      if (notifications.some((n) => !n.read_at && !isStockNote(n))) social.reload()
    }
  }

  const pendingIds = new Set(social.requests.map((r) => r.id))

  const go = (n: AppNotification) => {
    if (!n.read_at) markRead([n.id])
    const path = targetPath(n)
    setOpen(false)
    if (path) navigate(path)
  }

  const respond = async (n: AppNotification, status: 'accepted' | 'rejected') => {
    if (n.data.request_id == null) return
    await social.respondToRequest(n.data.request_id, status)
    refresh() // the database marks the request's notification read
  }

  const label = unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        type="button"
        className={`${styles.bellBtn} ${open ? styles.bellOpen : ''}`}
        onClick={toggle}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifications"
      >
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className={styles.panel} role="dialog" aria-label="Notifications">
          <div className={styles.panelHead}>
            {showSettings ? (
              <>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => setShowSettings(false)}
                  aria-label="Back to notifications"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <span className={styles.title}>Notify me about</span>
              </>
            ) : (
              <>
                <span className={styles.title}>Notifications</span>
                <div className={styles.headActions}>
                  {unreadCount > 0 && (
                    <button type="button" className={styles.textBtn} onClick={markAllRead}>
                      Mark all read
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button type="button" className={styles.textBtn} onClick={clearAll}>
                      Clear
                    </button>
                  )}
                  {!settings.unavailable && (
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => setShowSettings(true)}
                      aria-label="Notification settings"
                      title="Settings"
                    >
                      <Settings size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {showSettings ? (
            <ul className={styles.settings}>
              {MUTABLE_TYPES.map((t) => {
                const on = !settings.isMuted(t.type)
                return (
                  <li key={t.type}>
                    <label className={styles.settingRow}>
                      <span className={styles.settingText}>
                        <span>{t.label}</span>
                        {'hint' in t && <span className={styles.settingHint}>{t.hint}</span>}
                      </span>
                      <input
                        type="checkbox"
                        role="switch"
                        className={styles.switch}
                        checked={on}
                        onChange={() => settings.toggle(t.type)}
                      />
                    </label>
                  </li>
                )
              })}
            </ul>
          ) : loading ? (
            <p className={styles.empty}>Loading…</p>
          ) : unavailable ? (
            <p className={styles.empty}>Notifications aren't available right now.</p>
          ) : notifications.length === 0 ? (
            <div className={styles.empty}>
              <Bell size={28} aria-hidden="true" />
              <p>You're all caught up.</p>
              <p className={styles.hint}>
                Follow requests, friends' trades, earnings dates and your price alerts show up here.
              </p>
            </div>
          ) : (
            <ul className={styles.list}>
              {notifications.map((n) => {
                const { who, text } = describe(n)
                const pending =
                  n.type === 'follow_request' &&
                  n.data.request_id != null &&
                  pendingIds.has(n.data.request_id)
                return (
                  <li key={n.id} className={`${styles.item} ${n.read_at ? '' : styles.unread}`}>
                    <button type="button" className={styles.itemMain} onClick={() => go(n)}>
                      <span className={styles.avatar}>
                        {isStockNote(n) ? (
                          <span className={styles.alertIcon}>
                            <TypeIcon n={n} />
                          </span>
                        ) : (
                          <Avatar
                            name={n.actor?.name || n.actor?.username || '?'}
                            avatarUrl={n.actor?.avatar_url}
                            size={36}
                          />
                        )}
                        {!isStockNote(n) && (
                          <span className={styles.typeDot}>
                            <SmallIcon n={n} />
                          </span>
                        )}
                      </span>
                      <span className={styles.body}>
                        <span className={styles.text}>
                          <strong>{who}</strong> {text}
                        </span>
                        <span className={styles.time}>
                          {timeAgo(n.created_at)}
                          {n.type === 'friend_trade' && n.data.portfolio_name
                            ? ` · ${n.data.portfolio_name}`
                            : ''}
                        </span>
                      </span>
                      {!n.read_at && <span className={styles.dot} aria-label="Unread" />}
                    </button>
                    {pending && (
                      <div className={styles.requestActions}>
                        <button
                          type="button"
                          className={styles.accept}
                          onClick={() => respond(n, 'accepted')}
                        >
                          <Check size={16} aria-hidden="true" /> Accept
                        </button>
                        <button
                          type="button"
                          className={styles.decline}
                          onClick={() => respond(n, 'rejected')}
                        >
                          <X size={16} aria-hidden="true" /> Decline
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
