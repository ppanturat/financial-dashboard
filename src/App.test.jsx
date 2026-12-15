// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, fireEvent, cleanup } from '@testing-library/react'
import { useLocation, useNavigate } from 'react-router'

// data hooks are mocked: these tests cover navigation, not data loading
const folders = [
  { id: 'f1', name: 'Tech', tickers: ['AAPL', 'NVDA'] },
  { id: 'f2', name: 'Energy', tickers: ['XOM'] },
]
vi.mock('./hooks/useAuth', () => ({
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
vi.mock('./hooks/useFolders', () => ({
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
vi.mock('./hooks/usePortfolio', () => ({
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
vi.mock('./hooks/useSocial', () => ({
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
vi.mock('./pages/MarketView', () => ({
  MarketView: ({ activeTicker }) => <div data-testid="page">market:{activeTicker}</div>,
}))
vi.mock('./pages/PortfolioView', () => ({
  PortfolioView: () => <div data-testid="page">portfolio</div>,
}))
vi.mock('./pages/SocialView', () => ({
  SocialView: () => <div data-testid="page">social</div>,
}))
vi.mock('./pages/GlobalIntelligence', () => ({
  GlobalIntelligence: () => <div data-testid="page">news</div>,
}))

import App from './App'
import { renderApp } from './test/renderApp'

const page = () => screen.getByTestId('page').textContent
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
  it('opens the market tab on the first ticker of the first folder', () => {
    start()
    expect(page()).toBe('market:AAPL')
  })

  it('switches tickers from the header chips', () => {
    start()
    chip('NVDA')
    expect(page()).toBe('market:NVDA')
  })

  it('switches tabs from the sidebar and keeps the market ticker', () => {
    start()
    chip('NVDA')
    nav('Portfolio')
    expect(page()).toBe('portfolio')
    nav('Network')
    expect(page()).toBe('social')
    nav('News Feed')
    expect(page()).toBe('news')
    nav('Market View')
    expect(page()).toBe('market:NVDA')
  })

  it('selecting a folder shows its first ticker', () => {
    start()
    fireEvent.click(screen.getAllByText('Energy')[0])
    expect(page()).toBe('market:XOM')
  })
})

describe('App URLs', () => {
  it('replaces / with the first ticker URL', () => {
    start('/')
    expect(path()).toBe('/stock/AAPL')
  })

  it('opens a deep-linked stock without replacing it', () => {
    start('/stock/tsla')
    expect(page()).toBe('market:TSLA')
    expect(path()).toBe('/stock/tsla')
  })

  it.each([
    ['/portfolio', 'portfolio'],
    ['/network', 'social'],
    ['/news', 'news'],
  ])('opens %s directly', (url, expected) => {
    start(url)
    expect(page()).toBe(expected)
    expect(path()).toBe(url)
  })

  it('puts tab and ticker changes in the URL', () => {
    start()
    chip('NVDA')
    expect(path()).toBe('/stock/NVDA')
    nav('Portfolio')
    expect(path()).toBe('/portfolio')
    nav('Market View')
    expect(path()).toBe('/stock/NVDA')
  })

  it('goes back through tickers and tabs with browser history', () => {
    start()
    chip('NVDA')
    nav('Portfolio')
    fireEvent.click(screen.getByText('history-back'))
    expect(page()).toBe('market:NVDA')
    fireEvent.click(screen.getByText('history-back'))
    expect(page()).toBe('market:AAPL')
  })

  it('sends unknown paths to the market view', () => {
    start('/does-not-exist')
    expect(path()).toBe('/stock/AAPL')
    expect(page()).toBe('market:AAPL')
  })
})
