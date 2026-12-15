// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { useLocation, useNavigate } from 'react-router'

// data hooks are mocked: these tests cover navigation, not data loading
const folders = [
  { id: 'f1', name: 'Tech', tickers: ['AAPL', 'NVDA'] },
  { id: 'f2', name: 'Energy', tickers: ['XOM'] },
]
vi.mock('../features/auth/useAuth', () => ({
  useAuth: () => ({
    session: { user: { id: 'u1', email: 'demo@example.com' } },
    loading: false,
    passwordRecovery: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    resetPassword: vi.fn(),
    updatePassword: vi.fn(),
  }),
}))
vi.mock('../features/market/useFolders', () => ({
  useFolders: () => ({
    folders,
    loading: false,
    createFolder: vi.fn(),
    renameFolder: vi.fn(),
    deleteFolder: vi.fn(),
    addTicker: vi.fn(async (_fid, symbol) => symbol),
    removeTicker: vi.fn(),
  }),
}))
vi.mock('../features/portfolio/usePortfolio', () => ({
  usePortfolio: () => ({
    portfolioFolders: [{ id: 'p1', name: 'Main', is_public: false }],
    activePortfolioId: 'p1',
    setActivePortfolioId: vi.fn(),
    loadingFolders: false,
    togglePortfolioPrivacy: vi.fn(),
    holdings: [],
    livePrices: {},
    loadingHoldings: false,
    createPortfolioFolder: vi.fn(),
    importMarketFolder: vi.fn(),
    renamePortfolioFolder: vi.fn(),
    deletePortfolioFolder: vi.fn(),
    saveHolding: vi.fn(),
    removeHolding: vi.fn(),
  }),
}))
vi.mock('../features/network/useSocial', () => ({
  useSocial: () => ({
    profiles: [],
    filteredProfiles: () => [],
    requests: [],
    sentRequests: [],
    feed: [],
    feedHoldings: {},
    followedUsers: [],
    followers: [],
    getSentRequestStatus: () => null,
  }),
}))
vi.mock('../features/market/MarketPage', () => ({
  MarketPage: ({ activeTicker }) => <div data-testid="page">market:{activeTicker}</div>,
}))
vi.mock('../features/portfolio/PortfolioPage', () => ({
  PortfolioPage: () => <div data-testid="page">portfolio</div>,
}))
vi.mock('../features/network/NetworkPage', () => ({
  NetworkPage: () => <div data-testid="page">social</div>,
}))
vi.mock('../features/news/NewsPage', () => ({
  NewsPage: () => <div data-testid="page">news</div>,
}))

import App from './App'
import { renderApp } from '../test/renderApp'

const page = () => screen.queryByTestId('page')?.textContent
// tabs are lazy-loaded, so wait for the page to appear
const expectPage = (text) => waitFor(() => expect(page()).toBe(text))
const path = () => screen.getByTestId('path').textContent

// shows the router's current path next to the app
function WithPath() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <span data-testid="path">{location.pathname}</span>
      <button onClick={() => navigate(-1)}>history-back</button>
      <App />
    </>
  )
}
const start = (url = '/') => renderApp(<WithPath />, url)
const nav = (label) => fireEvent.click(screen.getAllByRole('button', { name: label })[0])
const chip = (t) => fireEvent.click(screen.getByText(t, { selector: '.chip-ticker' }))

beforeEach(() => {
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
})
afterEach(cleanup)

describe('App navigation', () => {
  it('opens the market tab on the first ticker of the first folder', async () => {
    start()
    await expectPage('market:AAPL')
  })

  it('switches tickers from the header chips', async () => {
    start()
    chip('NVDA')
    await expectPage('market:NVDA')
  })

  it('switches tabs from the sidebar and keeps the market ticker', async () => {
    start()
    chip('NVDA')
    nav('Portfolio')
    await expectPage('portfolio')
    nav('Network')
    await expectPage('social')
    nav('News Feed')
    await expectPage('news')
    nav('Market View')
    await expectPage('market:NVDA')
  })

  it('clicking the current tab keeps an open friend portfolio', async () => {
    start('/u/friend')
    await expectPage('social')
    nav('Network')
    expect(path()).toBe('/u/friend')
    nav('Portfolio')
    await expectPage('portfolio')
    nav('Network')
    expect(path()).toBe('/network')
  })

  it('selecting a folder shows its first ticker', async () => {
    start()
    fireEvent.click(screen.getAllByText('Energy')[0])
    await expectPage('market:XOM')
  })
})

describe('App URLs', () => {
  it('replaces / with the first ticker URL', async () => {
    start('/')
    expect(path()).toBe('/stock/AAPL')
  })

  it('opens a deep-linked stock without replacing it', async () => {
    start('/stock/tsla')
    await expectPage('market:TSLA')
    expect(path()).toBe('/stock/tsla')
  })

  it.each([
    ['/portfolio', 'portfolio'],
    ['/network', 'social'],
    ['/u/friend', 'social'],
    ['/news', 'news'],
  ])('opens %s directly', async (url, expected) => {
    start(url)
    await expectPage(expected)
    expect(path()).toBe(url)
  })

  it('puts tab and ticker changes in the URL', async () => {
    start()
    chip('NVDA')
    expect(path()).toBe('/stock/NVDA')
    nav('Portfolio')
    expect(path()).toBe('/portfolio')
    nav('Market View')
    expect(path()).toBe('/stock/NVDA')
  })

  it('goes back through tickers and tabs with browser history', async () => {
    start()
    chip('NVDA')
    nav('Portfolio')
    fireEvent.click(screen.getByText('history-back'))
    await expectPage('market:NVDA')
    fireEvent.click(screen.getByText('history-back'))
    await expectPage('market:AAPL')
  })

  it('sends unknown paths to the market view', async () => {
    start('/does-not-exist')
    expect(path()).toBe('/stock/AAPL')
    await expectPage('market:AAPL')
  })
})
