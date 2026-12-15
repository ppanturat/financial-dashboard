/**
 * Regenerates the README screenshots in docs/screenshots/ with sample data:
 *   npm run screenshots
 * Skipped in the normal e2e run. Every number shown is made up.
 */
import { devices, test, type Browser } from '@playwright/test'
import {
  demoUser,
  friendUserId,
  installFakeBackend,
  snapshot,
  type FakeBackendOptions,
} from './fakeBackend'

test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 (npm run screenshots)')

const OUT = 'docs/screenshots'

const PRICES: Record<string, number> = {
  AAPL: 231.25,
  MSFT: 448.3,
  NVDA: 140.1,
  GOOGL: 178.6,
  VOO: 545.2,
  KO: 62.4,
  AMD: 151.8,
}

const holding = (
  id: number,
  folderId: number,
  userId: string,
  ticker: string,
  amount: number,
  buyPrice: number,
  day: number,
) => ({
  id,
  folder_id: folderId,
  user_id: userId,
  ticker,
  amount,
  buy_price: buyPrice,
  created_at: `2026-12-${String(day).padStart(2, '0')}T09:00:00Z`,
})

const SAMPLE: FakeBackendOptions = {
  prices: PRICES,
  tables: {
    folders: [
      {
        id: 'f1',
        user_id: demoUser.id,
        name: 'Big Tech',
        created_at: '2026-01-01',
        portfolio_items: ['AAPL', 'MSFT', 'NVDA', 'GOOGL'].map((ticker) => ({ ticker })),
      },
      {
        id: 'f2',
        user_id: demoUser.id,
        name: 'Dividends',
        created_at: '2026-01-02',
        portfolio_items: [{ ticker: 'KO' }],
      },
    ],
    portfolio_folders: [
      { id: 1, name: 'Long Term', user_id: demoUser.id, is_public: true, created_at: '2026-12-01' },
      {
        id: 2,
        name: 'Experiments',
        user_id: demoUser.id,
        is_public: false,
        created_at: '2026-12-02',
      },
      { id: 9, name: 'Growth', user_id: friendUserId, is_public: true, created_at: '2026-12-10' },
    ],
    portfolio_holdings: [
      holding(1, 1, demoUser.id, 'AAPL', 15, 180, 1),
      holding(2, 1, demoUser.id, 'MSFT', 8, 330, 1),
      holding(3, 1, demoUser.id, 'NVDA', 40, 45, 1),
      holding(4, 1, demoUser.id, 'VOO', 6, 420, 1),
      holding(5, 1, demoUser.id, 'KO', 30, 58, 1),
      holding(9, 9, friendUserId, 'NVDA', 12, 118, 12),
      holding(10, 9, friendUserId, 'AMD', 20, 160, 13),
      holding(11, 9, friendUserId, 'GOOGL', 10, 150, 14),
    ],
    profiles: [
      { id: demoUser.id, name: 'Demo User', username: 'demo', avatar_url: null },
      { id: friendUserId, name: 'Sample Friend', username: 'friend', avatar_url: null },
    ],
    follow_requests: [
      { id: 1, requester_user_id: demoUser.id, target_user_id: friendUserId, status: 'accepted' },
    ],
  },
  apiOverrides: {
    '/api/data/': (ticker) => {
      const base = JSON.parse(snapshot('data_equity_1m'))
      const end = PRICES[ticker ?? ''] ?? 100
      const points = 21
      // a gentle made-up path that ends on the sample price
      const chart = Array.from({ length: points }, (_, i) => {
        const t = i / (points - 1)
        const price = end * (0.93 + 0.07 * t + 0.015 * Math.sin(i * 0.9))
        const date = new Date(Date.UTC(2026, 10, 14 + i))
        return {
          price: Number((i === points - 1 ? end : price).toFixed(2)),
          timestamp: date.toISOString(),
        }
      })
      return {
        ...base,
        chart,
        description:
          'Sample company profile. All prices, metrics and news in these screenshots are made up.',
      }
    },
    '/api/market-news': () => ({
      news: [
        ['Sample headline: chipmakers lead a broad market rally', 'Sample Wire', 2],
        [
          'Sample headline: what the next rate decision could mean for growth stocks',
          'Sample Desk',
          5,
        ],
        ['Sample headline: dividend payers hold steady as yields ease', 'Sample Wire', 9],
        ['Sample headline: cloud spending outlook lifts software names', 'Sample Desk', 20],
      ].map(([title, source, hoursAgo]) => ({
        title,
        source,
        summary: 'Illustrative summary text for the README screenshot.',
        url: 'https://example.com/',
        publishedAt: new Date(Date.now() - Number(hoursAgo) * 3_600_000).toISOString(),
      })),
    }),
    '/api/news/': () => ({ news: [] }),
  },
}

async function openApp(browser: Browser, contextOptions: Parameters<Browser['newContext']>[0]) {
  const context = await browser.newContext({
    ...contextOptions,
    baseURL: test.info().project.use.baseURL,
  })
  const page = await context.newPage()
  await installFakeBackend(page, SAMPLE)
  await page.goto('/')
  await page.getByPlaceholder('Email address').first().fill('demo@example.com')
  await page.getByPlaceholder('Password').fill('password')
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await page.waitForURL(/\/stock\//)
  return { context, page }
}

test('README screenshots', async ({ browser }) => {
  test.setTimeout(120_000)
  const { context, page } = await openApp(browser, {
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
  })
  for (const [path, name] of [
    ['/stock/NVDA', 'market'],
    ['/portfolio', 'portfolio'],
    ['/network', 'network'],
    ['/news', 'news'],
  ]) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1500) // chart animations
    await page.screenshot({ path: `${OUT}/${name}.png` })
  }
  await context.close()

  const phone = await openApp(browser, { ...devices['Pixel 7'] })
  await phone.page.goto('/portfolio')
  await phone.page.waitForLoadState('networkidle')
  await phone.page.waitForTimeout(1500)
  await phone.page.screenshot({ path: `${OUT}/mobile-portfolio.png` })
  await phone.context.close()
})
