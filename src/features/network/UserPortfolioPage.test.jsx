// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { makeQueryWrapper } from '../../test/queryWrapper'

vi.mock('../../lib/api', () => ({ api: { bulkPrices: vi.fn() } }))
vi.mock('../../lib/formatters', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchThbRate: () => Promise.resolve(35),
}))
// the charts need real layout; stub them so only the numbers are under test
vi.mock('../portfolio/PortfolioPage', () => ({
  AssetRow: ({ holding }) => (
    <div data-testid="row">
      {holding.ticker} {holding.livePrice}
    </div>
  ),
  PieLegend: () => null,
  GrowthChart: () => null,
  DividendChart: () => null,
}))

import { api } from '../../lib/api'
import { UserPortfolioPage } from './UserPortfolioPage'

const user = { id: 'u2', name: 'Friend', username: 'friend' }
const feed = [
  { id: 'p1', user_id: 'u2', name: 'Main' },
  { id: 'px', user_id: 'someone-else', name: 'Theirs' },
]
const feedHoldings = [
  { id: 'h1', folder_id: 'p1', ticker: 'AAPL', amount: 2, buy_price: 100 },
  { id: 'h2', folder_id: 'p1', ticker: 'NVDA', amount: 1, buy_price: 50 },
  { id: 'h3', folder_id: 'p1', ticker: 'AAPL', amount: 1, buy_price: 100 },
  { id: 'h4', folder_id: 'px', ticker: 'TSLA', amount: 1, buy_price: 10 },
]

const show = (props = {}) =>
  render(
    <UserPortfolioPage
      user={user}
      feed={feed}
      feedHoldings={feedHoldings}
      onBack={() => {}}
      {...props}
    />,
    { wrapper: makeQueryWrapper() },
  )

describe('UserPortfolioPage prices', () => {
  beforeEach(() => {
    api.bulkPrices.mockReset()
  })
  afterEach(cleanup)

  it("prices only this investor's tickers, once each", async () => {
    api.bulkPrices.mockResolvedValue({ AAPL: 150, NVDA: 40 })
    show()
    await waitFor(() => expect(screen.getByText('$490.00')).toBeTruthy())
    expect(api.bulkPrices).toHaveBeenCalledTimes(1)
    expect(api.bulkPrices.mock.calls[0][0]).toBe('AAPL,NVDA')
    expect(screen.getAllByTestId('row').map((r) => r.textContent)).toEqual([
      'AAPL 150',
      'AAPL 150',
      'NVDA 40',
    ])
  })

  it('falls back to the buy price until prices load', async () => {
    let release
    api.bulkPrices.mockReturnValue(new Promise((r) => (release = r)))
    show()
    expect(screen.getByText('$350.00')).toBeTruthy()
    release({ AAPL: 150, NVDA: 40 })
    await waitFor(() => expect(screen.getByText('$490.00')).toBeTruthy())
  })

  it('shows "No public holdings." without asking for prices when there are none', async () => {
    show({ feedHoldings: [] })
    expect(await screen.findAllByText('No public holdings.')).toHaveLength(2)
    expect(api.bulkPrices).not.toHaveBeenCalled()
  })
})
