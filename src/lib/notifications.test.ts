// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  daysUntil,
  describe as describeNote,
  directionFor,
  earningsWhen,
  targetPath,
  timeAgo,
} from './notifications'
import { isAlertHit } from '../hooks/usePriceAlerts'
import type { AppNotification } from '../types/db'

const note = (over: Partial<AppNotification>): AppNotification => ({
  id: 1,
  user_id: 'u1',
  actor_id: 'a1',
  type: 'follow_request',
  data: {},
  read_at: null,
  created_at: '2026-12-15T10:00:00Z',
  actor: { id: 'a1', username: 'maya_growth', name: 'Maya', avatar_url: null },
  ...over,
})

describe('timeAgo', () => {
  const now = Date.parse('2026-12-15T12:00:00Z')
  it('uses short relative units', () => {
    expect(timeAgo('2026-12-15T11:59:30Z', now)).toBe('now')
    expect(timeAgo('2026-12-15T11:55:00Z', now)).toBe('5m')
    expect(timeAgo('2026-12-15T09:00:00Z', now)).toBe('3h')
    expect(timeAgo('2026-12-13T12:00:00Z', now)).toBe('2d')
  })
})

describe('notification text and links', () => {
  it('describes each type', () => {
    expect(describeNote(note({}))).toEqual({ who: 'Maya', text: 'wants to follow you' })
    expect(describeNote(note({ type: 'follow_accepted' })).text).toBe(
      'accepted your follow request',
    )
    expect(
      describeNote(
        note({
          type: 'friend_trade',
          data: { ticker: 'NVDA', action: 'sell', shares: 3, price: 120.5 },
        }),
      ).text,
    ).toBe('sold 3 NVDA at $120.5')
    expect(
      describeNote(
        note({
          type: 'price_alert',
          actor: null,
          data: { ticker: 'AAPL', direction: 'below', target_price: 180, price: 179.2 },
        }),
      ),
    ).toEqual({ who: 'AAPL', text: 'is below $180 (now $179.2)' })
  })

  it('falls back to the username, then "Someone"', () => {
    expect(
      describeNote(note({ actor: { id: 'a1', username: 'ken', name: '', avatar_url: null } })).who,
    ).toBe('@ken')
    expect(describeNote(note({ actor: null })).who).toBe('Someone')
  })

  it('links to the right page', () => {
    expect(targetPath(note({}))).toBe('/network')
    expect(targetPath(note({ type: 'friend_trade' }))).toBe('/u/maya_growth')
    expect(targetPath(note({ type: 'follow_accepted', actor: null }))).toBe('/network')
    expect(targetPath(note({ type: 'price_alert', data: { ticker: 'BRK.B' } }))).toBe(
      '/stock/BRK.B',
    )
  })
})

describe('price alerts', () => {
  it('picks the direction from the current price', () => {
    expect(directionFor(150, 120)).toBe('above')
    expect(directionFor(100, 120)).toBe('below')
    expect(directionFor(100, null)).toBe('above')
  })

  it('hits when the price reaches the target', () => {
    expect(isAlertHit({ direction: 'above', target_price: 150 }, 150)).toBe(true)
    expect(isAlertHit({ direction: 'above', target_price: 150 }, 149.99)).toBe(false)
    expect(isAlertHit({ direction: 'below', target_price: 100 }, 99)).toBe(true)
    expect(isAlertHit({ direction: 'below', target_price: 100 }, 101)).toBe(false)
    expect(isAlertHit({ direction: 'below', target_price: 100 }, NaN)).toBe(false)
    expect(isAlertHit({ direction: 'below', target_price: 100 }, 0)).toBe(false)
  })
})

describe('earnings reminders', () => {
  const now = new Date(2026, 11, 15, 22, 30) // local time, late evening
  it('counts whole local days', () => {
    expect(daysUntil('2026-12-15', now)).toBe(0)
    expect(daysUntil('2026-12-16', now)).toBe(1)
    expect(daysUntil('2027-01-01', now)).toBe(17)
    expect(daysUntil('2026-12-10', now)).toBe(-5)
  })

  it('says when', () => {
    expect(earningsWhen('2026-12-15', now)).toBe('today')
    expect(earningsWhen('2026-12-16', now)).toBe('tomorrow')
    expect(earningsWhen('2026-12-20', now)).toBe('in 5 days')
    expect(earningsWhen('2027-01-28', now)).toBe('on Jan 28')
  })

  it('describes and links an earnings notification', () => {
    const n = note({ type: 'earnings', actor: null, data: { ticker: 'NVDA', date: '2099-01-01' } })
    expect(describeNote(n)).toEqual({ who: 'NVDA', text: 'reports earnings on Jan 1' })
    expect(targetPath(n)).toBe('/stock/NVDA')
  })
})
