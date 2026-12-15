/**
 * Fakes Supabase and the FastAPI backend at the network layer, so the smoke
 * tests run the real built app with no accounts, keys or Yahoo Finance calls.
 * Market responses reuse the backend test snapshots.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Page, Route } from '@playwright/test'

export const FAKE_SUPABASE_URL = 'http://127.0.0.1:5999'

const snapshotDir = fileURLToPath(new URL('../tests/backend/snapshots/', import.meta.url))
export const snapshot = (name: string) => readFileSync(`${snapshotDir}${name}.json`, 'utf8')

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const now = Math.floor(Date.now() / 1000)

export const demoUser = {
  id: '11111111-1111-1111-1111-111111111111',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'demo@example.com',
  user_metadata: { name: 'Demo User', username: 'demo' },
  app_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
}
const friendId = '22222222-2222-2222-2222-222222222222'

const accessToken = [
  b64({ alg: 'HS256', typ: 'JWT' }),
  b64({ sub: demoUser.id, exp: now + 3600, iat: now, role: 'authenticated', aud: 'authenticated' }),
  'sig',
].join('.')

const session = {
  access_token: accessToken,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: now + 3600,
  refresh_token: 'refresh',
  user: demoUser,
}

export type Row = Record<string, unknown>

export function makeTables(): Record<string, Row[]> {
  return {
    folders: [
      {
        id: 'f1',
        user_id: demoUser.id,
        name: 'Tech',
        created_at: '2026-01-01',
        portfolio_items: [{ ticker: 'AAPL' }, { ticker: 'NVDA' }],
      },
    ],
    portfolio_folders: [
      { id: 1, name: 'Main', user_id: demoUser.id, is_public: true, created_at: '2026-01-01' },
      {
        id: 9,
        name: 'Friend Growth',
        user_id: friendId,
        is_public: true,
        created_at: '2026-01-01',
      },
    ],
    portfolio_holdings: [
      {
        id: 1,
        folder_id: 1,
        user_id: demoUser.id,
        ticker: 'AAPL',
        amount: 10,
        buy_price: 100,
        created_at: '2026-01-01',
      },
      {
        id: 9,
        folder_id: 9,
        user_id: friendId,
        ticker: 'NVDA',
        amount: 5,
        buy_price: 100,
        created_at: '2026-01-01',
      },
    ],
    profiles: [
      { id: demoUser.id, name: 'Demo User', username: 'demo', avatar_url: null },
      { id: friendId, name: 'Friend', username: 'friend', avatar_url: null },
    ],
    follow_requests: [
      { id: 1, requester_user_id: demoUser.id, target_user_id: friendId, status: 'accepted' },
    ],
  }
}

/** applies PostgREST eq / neq / in filters from the query string */
function filterRows(rows: Row[], params: URLSearchParams) {
  let out = rows
  for (const [key, value] of params) {
    if (['select', 'order', 'limit', 'offset'].includes(key)) continue
    const [op, ...rest] = value.split('.')
    const arg = rest.join('.')
    if (op === 'eq') out = out.filter((r) => String(r[key]) === arg)
    if (op === 'neq') out = out.filter((r) => String(r[key]) !== arg)
    if (op === 'in') {
      const set = arg
        .replace(/^\(|\)$/g, '')
        .split(',')
        .map((s) => s.replace(/"/g, ''))
      out = out.filter((r) => set.includes(String(r[key])))
    }
  }
  return out
}

export const friendUserId = friendId

export interface FakeBackendOptions {
  /** Supabase rows by table name */
  tables?: Record<string, Row[]>
  /** what /api/bulk_prices returns */
  prices?: Record<string, number>
  /** replaces the JSON body of matching /api responses, by path prefix */
  apiOverrides?: Record<string, (ticker: string | undefined) => unknown>
}

const API_SNAPSHOTS: [string, string][] = [
  ['/api/technicals', 'technicals'],
  ['/api/valuation', 'valuation'],
  ['/api/news', 'news'],
  ['/api/market-news', 'market_news'],
  ['/api/macro', 'macro'],
  ['/api/bulk_sectors', 'bulk_sectors'],
  ['/api/dividends', 'dividends'],
  ['/api/search', 'search'],
  ['/api/earnings', 'earnings'],
  ['/api/history', 'history'],
]

export async function installFakeBackend(page: Page, options: FakeBackendOptions = {}) {
  const tables = options.tables ?? makeTables()
  const prices = options.prices ?? { AAPL: 231.25, NVDA: 140.1 }

  await page.route('**/fonts.googleapis.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }),
  )
  await page.route('**/fonts.gstatic.com/**', (r) => r.fulfill({ status: 404, body: '' }))
  await page.route('**/open.er-api.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '{"rates":{"THB":34.5}}' }),
  )

  await page.route(`${FAKE_SUPABASE_URL}/**`, (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': '*',
        },
        body: JSON.stringify(body),
      })
    if (req.method() === 'OPTIONS') return json({})
    if (url.pathname === '/auth/v1/token') return json(session)
    if (url.pathname === '/auth/v1/user') return json(demoUser)
    const table = url.pathname.match(/^\/rest\/v1\/(\w+)/)?.[1]
    if (table) {
      const rows = filterRows(tables[table] ?? [], url.searchParams)
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      return json(single ? (rows[0] ?? null) : rows)
    }
    return json({})
  })

  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    let body = '{}'
    const override = Object.entries(options.apiOverrides ?? {}).find(([prefix]) =>
      path.startsWith(prefix),
    )
    if (override) {
      const ticker = path.split('/')[3]?.toUpperCase()
      body = JSON.stringify(override[1](ticker))
    } else if (path.startsWith('/api/data/')) {
      body = snapshot(
        url.searchParams.get('timeframe') === '1W' ? 'data_equity_1w' : 'data_equity_1m',
      )
    } else if (path.startsWith('/api/bulk_prices')) {
      body = JSON.stringify(prices)
    } else {
      const match = API_SNAPSHOTS.find(([prefix]) => path.startsWith(prefix))
      if (match) body = snapshot(match[1])
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body })
  })
}
