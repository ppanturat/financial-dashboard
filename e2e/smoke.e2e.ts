/**
 * Smoke tests: the built app loads, signs in and opens every tab and linkable
 * URL without a crash or console error. Supabase and the API are faked (see
 * fakeBackend.ts), so these check the frontend only.
 */
import { expect, test, type Page } from '@playwright/test'
import { installFakeBackend, snapshot } from './fakeBackend'

// errors the fake backend can cause on purpose, not app bugs
const IGNORED_ERRORS = [/Failed to load resource/]

function collectErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !IGNORED_ERRORS.some((re) => re.test(m.text()))) {
      errors.push(m.text())
    }
  })
  return errors
}

async function signIn(page: Page) {
  await page.goto('/')
  await page.getByPlaceholder('Email address').first().fill('demo@example.com')
  await page.getByPlaceholder('Password').fill('password')
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).toHaveURL(/\/stock\/AAPL$/)
}

test.beforeEach(async ({ page }) => {
  await installFakeBackend(page)
})

test('sign-in page renders', async ({ page }) => {
  const errors = collectErrors(page)
  await page.goto('/')
  await expect(page.getByText('Welcome Back')).toBeVisible()
  expect(errors).toEqual([])
})

test('every tab opens after sign-in', async ({ page }) => {
  const errors = collectErrors(page)
  await signIn(page)
  await expect(page.getByText('AAPL').filter({ visible: true }).first()).toBeVisible()

  // the sidebar on wide screens, the bottom tab bar on phones
  const nav = page.getByRole('navigation').filter({ visible: true }).first()
  const tabs: [RegExp, RegExp][] = [
    [/portfolio/i, /\/portfolio$/],
    [/network/i, /\/network$/],
    [/news/i, /\/news$/],
    [/market/i, /\/stock\/AAPL$/],
  ]
  for (const [label, url] of tabs) {
    await nav.getByRole('button', { name: label }).click()
    await expect(page).toHaveURL(url)
  }
  await expect(page.getByText('Total Balance')).toHaveCount(0)

  await page.goBack()
  await expect(page).toHaveURL(/\/news$/)
  expect(errors).toEqual([])
})

test('portfolio shows holdings with live P&L', async ({ page }) => {
  const errors = collectErrors(page)
  await signIn(page)
  await page.goto('/portfolio')
  await expect(page.getByText('Total Balance')).toBeVisible()
  await expect(page.getByText('AAPL').filter({ visible: true }).first()).toBeVisible()
  // the growth chart is drawn from /api/history closes, not a generated line
  await expect(page.getByText('Current holdings valued at past closing prices.')).toBeVisible()
  expect(errors).toEqual([])
})

test('deep links open a stock and a friend portfolio', async ({ page }) => {
  const errors = collectErrors(page)
  await signIn(page)

  await page.goto('/stock/NVDA')
  await expect(page).toHaveURL(/\/stock\/NVDA$/)
  await expect(page.getByText('NVDA').filter({ visible: true }).first()).toBeVisible()

  await page.goto('/u/friend')
  await expect(page.getByText('Friend', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Asset Allocation')).toBeVisible()

  await page.getByRole('button', { name: /back/i }).first().click()
  await expect(page).toHaveURL(/\/network$/)
  expect(errors).toEqual([])
})

test('market view groups its cards into sections you can jump to', async ({ page }) => {
  const errors = collectErrors(page)
  await signIn(page)
  const chips = page.getByRole('group', { name: 'Jump to section' })
  await expect(chips.getByRole('button')).toHaveText([
    'Overview',
    'Key metrics',
    'Assessment',
    'Valuation & technicals',
    'Risk & quant models',
    'News',
  ])

  await chips.getByRole('button', { name: 'Risk & quant models' }).click()
  await expect(page.getByText('Altman Z-Score')).toBeInViewport()
  await expect(page.getByText('Piotroski F-Score')).toBeVisible()
  await expect(page.getByText('Beneish M-Score')).toBeVisible()

  await chips.getByRole('button', { name: 'Valuation & technicals' }).click()
  await expect(page.getByText('Technical Trigger')).toBeInViewport()
  await expect(page.getByText(/Based on daily closes through/)).toBeVisible()

  // the sample stock scores "Mixed but Stable": the box follows that verdict
  // instead of turning red on its own count of bear points
  await expect(page.getByTestId('probability-check')).toHaveAttribute('data-stance', 'neutral')
  expect(errors).toEqual([])
})

test('an ETF hides the sections that only apply to single stocks', async ({ page }) => {
  await installFakeBackend(page, {
    apiOverrides: { '/api/data/': () => JSON.parse(snapshot('data_etf')) },
  })
  await signIn(page)
  const chips = page.getByRole('group', { name: 'Jump to section' })
  await expect(chips.getByRole('button')).toHaveText(['Overview', 'Holdings', 'Assessment', 'News'])
  await expect(page.getByText('Technical Trigger')).toHaveCount(0)
  await expect(page.getByText('Quant Models')).toHaveCount(0)
})
