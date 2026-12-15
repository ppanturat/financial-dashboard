// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { Routes, Route, useLocation } from 'react-router'
import { renderApp } from '../../test/renderApp'

// minimal Supabase stand-in: notifications come from `db.rows`; writes are recorded
const db = vi.hoisted(() => ({ rows: [], writes: [], muted: [] }))
vi.mock('../../lib/supabaseClient', () => {
  const builder = (table) => {
    let op = 'select'
    let patch = null
    const q = {
      select: () => q,
      order: () => q,
      limit: () => q,
      is: () => q,
      eq: () => q,
      in: () => q,
      update: (p) => ((op = 'update'), (patch = p), q),
      delete: () => ((op = 'delete'), q),
      upsert: (p) => ((op = 'upsert'), (patch = p), q),
      maybeSingle: () =>
        Promise.resolve({
          data: table === 'notification_settings' ? { muted_types: db.muted } : null,
          error: null,
        }),
      then: (resolve, reject) => {
        if (op !== 'select') db.writes.push([op, table, patch])
        if (op === 'upsert') db.muted = patch.muted_types
        if (op === 'update') db.rows = db.rows.map((r) => ({ ...r, ...patch }))
        if (op === 'delete') db.rows = []
        return Promise.resolve({ data: op === 'select' ? db.rows : null, error: null }).then(
          resolve,
          reject,
        )
      },
    }
    return q
  }
  return { supabase: { from: builder } }
})

import { NotificationBell } from './NotificationBell'

const session = { user: { id: 'u1' } }
const maya = { id: 'a1', username: 'maya_growth', name: 'Maya', avatar_url: null }
const lena = { id: 'a2', username: 'lena_index', name: 'Lena', avatar_url: null }

function Where() {
  return <span data-testid="path">{useLocation().pathname}</span>
}

function setup(social = {}) {
  const s = {
    requests: [],
    respondToRequest: vi.fn(async () => {}),
    reload: vi.fn(async () => {}),
    ...social,
  }
  renderApp(
    <>
      <NotificationBell session={session} social={s} />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </>,
  )
  return s
}

afterEach(cleanup)

beforeEach(() => {
  db.writes = []
  db.muted = []
  db.rows = [
    {
      id: 2,
      type: 'friend_trade',
      actor: maya,
      data: { ticker: 'NVDA', action: 'buy', shares: 5, price: 120, portfolio_name: 'Growth bets' },
      read_at: null,
      created_at: new Date().toISOString(),
    },
    {
      id: 1,
      type: 'follow_request',
      actor: lena,
      data: { request_id: 77 },
      read_at: null,
      created_at: new Date().toISOString(),
    },
  ]
})

describe('NotificationBell', () => {
  it('shows the unread count and lists notifications', async () => {
    setup()
    const bell = await screen.findByRole('button', { name: 'Notifications, 2 unread' })
    expect(bell.textContent).toContain('2')
    fireEvent.click(bell)
    expect(screen.getByText(/bought 5 NVDA at \$120/)).toBeTruthy()
    expect(screen.getByText(/wants to follow you/)).toBeTruthy()
  })

  it('opens the investor on click and marks it read', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: /2 unread/ }))
    fireEvent.click(screen.getByText(/bought 5 NVDA/))
    expect(screen.getByTestId('path').textContent).toContain('/u/maya_growth')
    await waitFor(() =>
      expect(db.writes).toContainEqual(['update', 'notifications', expect.anything()]),
    )
  })

  it('accepts a pending follow request from the bell', async () => {
    const social = setup({ requests: [{ id: 77 }] })
    fireEvent.click(await screen.findByRole('button', { name: /2 unread/ }))
    fireEvent.click(screen.getByRole('button', { name: /Accept/ }))
    await waitFor(() => expect(social.respondToRequest).toHaveBeenCalledWith(77, 'accepted'))
  })

  it('hides Accept once the request is answered', async () => {
    setup({ requests: [] })
    fireEvent.click(await screen.findByRole('button', { name: /2 unread/ }))
    expect(screen.queryByRole('button', { name: /Accept/ })).toBeNull()
  })

  it('marks all read', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: /2 unread/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }))
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeTruthy()
  })

  it('shows an empty state', async () => {
    db.rows = []
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications' }))
    expect(await screen.findByText("You're all caught up.")).toBeTruthy()
  })

  it('mutes a notification type from the settings view', async () => {
    db.muted = ['earnings']
    setup()
    fireEvent.click(await screen.findByRole('button', { name: /2 unread/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Notification settings' }))
    const trades = await screen.findByRole('switch', { name: /Friends' trades/ })
    const earnings = screen.getByRole('switch', { name: /Earnings reminders/ })
    await waitFor(() => expect(earnings.checked).toBe(false))
    expect(trades.checked).toBe(true)
    fireEvent.click(trades)
    await waitFor(() => expect(db.muted).toEqual(['earnings', 'friend_trade']))
    expect(trades.checked).toBe(false)
  })
})
