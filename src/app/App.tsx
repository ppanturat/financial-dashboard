import { useState, useRef, useEffect, lazy, Suspense } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../features/auth/useAuth'
import { useFolders } from '../features/market/useFolders'
import { usePortfolio } from '../features/portfolio/usePortfolio'
import { useSearch } from '../features/search/useSearch'
import { useModal } from '../components/ui/useModal'
import { useSocial } from '../features/network/useSocial'
import { usePriceAlertChecker } from '../features/notifications/usePriceAlerts'
import { useEarningsReminders } from '../features/notifications/useEarningsReminders'

import { AuthPage } from '../features/auth/AuthPage'
import { SetNewPasswordPage } from '../features/auth/SetNewPasswordPage'

// each tab is its own chunk, so the sign-in page and the first tab load
// without the code (and chart library) of every other tab
const MarketPage = lazy(() =>
  import('../features/market/MarketPage').then((m) => ({ default: m.MarketPage })),
)
const PortfolioPage = lazy(() =>
  import('../features/portfolio/PortfolioPage').then((m) => ({ default: m.PortfolioPage })),
)
const NetworkPage = lazy(() =>
  import('../features/network/NetworkPage').then((m) => ({ default: m.NetworkPage })),
)
const NewsPage = lazy(() =>
  import('../features/news/NewsPage').then((m) => ({ default: m.NewsPage })),
)

import { Sidebar } from '../components/layout/Sidebar'
import { Header } from '../components/layout/Header'
import { BottomNav } from '../components/layout/BottomNav'
import { ConfirmModal } from '../components/ui/ConfirmModal'
import { NotificationBell } from '../features/notifications/NotificationBell'

import { parseRoute, stockPath, tabPath, type Tab } from './routes'
import type { SidebarFolder } from '../components/layout/Sidebar'
import type { WatchlistFolder } from '../types/db'
import '../styles/index.css'

export default function App() {
  const {
    session: authSession,
    loading: authLoading,
    signIn,
    signUp,
    signOut,
    resetPassword,
    passwordRecovery,
    updatePassword,
  } = useAuth()
  // useAuth is still JS, so its session type is inferred as `undefined`. At
  // runtime it starts undefined (loading), then holds the session or null;
  // the hooks below only test it for truthiness, so undefined acts as null.
  const session = authSession as unknown as Session | null

  const {
    folders,
    loading: foldersLoading,
    createFolder,
    renameFolder,
    deleteFolder,
    addTicker,
    removeTicker,
  } = useFolders(session)

  const {
    portfolioFolders,
    activePortfolioId,
    setActivePortfolioId,
    loadingFolders: portfolioLoading,
    togglePortfolioPrivacy: _togglePrivacy,
    holdings,
    livePrices,
    loadingHoldings,
    createPortfolioFolder,
    importMarketFolder,
    renamePortfolioFolder,
    deletePortfolioFolder,
    saveHolding,
    removeHolding,
  } = usePortfolio(session)

  // fallback in case the hook doesn't expose togglePortfolioPrivacy yet
  const togglePortfolioPrivacy =
    _togglePrivacy ??
    ((folderId: number, isPublic: boolean) => {
      supabase.from('portfolio_folders').update({ is_public: isPublic }).eq('id', folderId)
    })

  // the active tab and market ticker live in the URL (see lib/routes.ts) so
  // they can be linked to and work with the browser's back/forward buttons
  const location = useLocation()
  const navigate = useNavigate()
  const route = parseRoute(location.pathname)
  const activeTab = route.tab

  // the market ticker is remembered while another tab is open, so returning
  // to Market View shows the same stock (as before URLs existed)
  const [lastTicker, setLastTicker] = useState(route.ticker ?? '')
  if (route.ticker && route.ticker !== lastTicker) setLastTicker(route.ticker)
  const activeTicker = activeTab === 'market' ? (route.ticker ?? '') : lastTicker

  // re-selecting the current tab does nothing, as before routing (so an open
  // friend portfolio stays open and no duplicate history entry is added)
  const setActiveTab = (tab: Tab) => {
    if (tab !== activeTab) navigate(tabPath(tab, lastTicker))
  }
  // updates the remembered ticker; only changes the URL on the market tab
  const setActiveTicker = (
    ticker: string,
    { replace = false, showMarket = false }: { replace?: boolean; showMarket?: boolean } = {},
  ) => {
    setLastTicker(ticker)
    if (activeTab === 'market' || showMarket) navigate(stockPath(ticker), { replace })
  }

  const [activeFolderId, setActiveFolderId] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  // collapsed icon-only sidebar on wide screens, remembered between visits
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sc_sidebar_collapsed') === 'true'
    } catch {
      return false
    }
  })
  const toggleSidebarCollapsed = () =>
    setSidebarCollapsed((c) => {
      try {
        localStorage.setItem('sc_sidebar_collapsed', String(!c))
      } catch {
        /* private browsing: not remembered, which is fine */
      }
      return !c
    })

  const { modal, confirm, close: closeModal, execute: executeModal } = useModal()
  const search = useSearch()
  const social = useSocial(session)
  usePriceAlertChecker(session)
  useEarningsReminders(session)
  const searchRef = useRef<HTMLDivElement>(null)

  // auto-select first folder on load. kept as an effect (not derived at
  // render) because several handlers below read `activeFolderId` directly
  // and need it to hold a real id once folders finish loading, not just a
  // display-time fallback.
  useEffect(() => {
    if (!foldersLoading && folders.length > 0 && !activeFolderId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveFolderId(folders[0].id)
      // a deep link like /stock/NVDA keeps its ticker
      if (!route.ticker) setActiveTicker(folders[0].tickers[0] ?? '', { replace: true })
    }
  }, [folders, foldersLoading])

  // close search dropdown on outside click
  useEffect(() => {
    const fn = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) search.close()
    }
    document.addEventListener('mousedown', fn)
    return () => document.removeEventListener('mousedown', fn)
  }, [])

  if (authLoading)
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          background: 'var(--bg, #f5f3ee)',
        }}
      >
        <span style={{ opacity: 0.4, fontSize: 'var(--fs-lg)' }}>Loading…</span>
      </div>
    )
  if (!session)
    return <AuthPage onSignIn={signIn} onSignUp={signUp} onResetPassword={resetPassword} />
  if (passwordRecovery)
    return <SetNewPasswordPage onUpdatePassword={updatePassword} onSignOut={signOut} />
  if (!route.known) return <Navigate to="/" replace />

  // which folder list + active id to show in the sidebar
  const isMarket = activeTab === 'market'
  const currentFolders = isMarket ? folders : portfolioFolders
  const currentActiveId = isMarket ? activeFolderId : activePortfolioId
  const currentLoading = isMarket ? foldersLoading : portfolioLoading

  // active folder for header title
  const activeFolder = isMarket
    ? folders.find((f) => f.id === activeFolderId)
    : portfolioFolders.find((f) => f.id === activePortfolioId)

  // tabs that show no folder name / ticker chips in the header
  const cleanHeaderTabs = new Set(['social', 'intelligence'])

  // ── Folder handlers ────────────────────────────────────────────────────────
  const handleSelectFolder = (folder: SidebarFolder) => {
    if (isMarket) {
      setActiveFolderId(folder.id as string)
      setActiveTicker((folder as WatchlistFolder).tickers[0] ?? '')
    } else {
      setActivePortfolioId(folder.id as number)
    }
    setSidebarOpen(false)
  }

  const handleCreateFolder = (name: string) =>
    isMarket ? createFolder(name) : createPortfolioFolder(name)

  const handleRenameFolder = (id: string | number, name: string) =>
    confirm('Rename Folder', `Rename to "${name}"?`, () =>
      isMarket ? renameFolder(id as string, name) : renamePortfolioFolder(id as number, name),
    )

  const handleDeleteFolder = (id: string | number) =>
    confirm('Delete Folder', 'Permanently delete this folder?', () => {
      if (isMarket) {
        deleteFolder(id as string)
        if (activeFolderId === id) setActiveFolderId(null)
      } else {
        deletePortfolioFolder(id as number)
        if (activePortfolioId === id) setActivePortfolioId(null)
      }
    })

  const handleAddTicker = async (symbol: string) => {
    // adding from the portfolio tab switches to Market View, as before
    const showMarket = activeTab === 'portfolio'
    if (showMarket) setActiveTab('market')
    let fid: string | null | undefined = activeFolderId
    if (!fid && folders.length === 0) {
      const f = await createFolder('My Folder')
      fid = f?.id
      if (fid) setActiveFolderId(fid)
    } else if (!fid) {
      fid = folders[0].id
      setActiveFolderId(fid)
    }
    if (!fid) return
    const ticker = await addTicker(fid, symbol, session.user.id)
    setActiveTicker(ticker, { showMarket })
  }

  return (
    <div className="layout">
      {sidebarOpen && <div className="overlay" onClick={() => setSidebarOpen(false)} />}
      <ConfirmModal modal={modal} onClose={closeModal} onExecute={executeModal} />

      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
        session={session}
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab)
          setSidebarOpen(false)
        }}
        folders={currentFolders}
        activeFolderId={currentActiveId}
        fetchingFolders={currentLoading}
        marketFolders={folders}
        onSelectFolder={handleSelectFolder}
        onCreateFolder={handleCreateFolder}
        onImportFolder={importMarketFolder}
        onRenameFolder={handleRenameFolder}
        onDeleteFolder={handleDeleteFolder}
        onSignOut={signOut}
      />

      <main className="main">
        <Header
          activeTab={activeTab}
          folderName={cleanHeaderTabs.has(activeTab) ? null : activeFolder?.name}
          tickers={
            activeTab === 'market'
              ? ((activeFolder as WatchlistFolder | undefined)?.tickers ?? [])
              : []
          }
          activeTicker={activeTicker}
          onSelectTicker={setActiveTicker}
          onRemoveTicker={(symbol) =>
            confirm('Remove Asset', `Remove ${symbol}?`, () =>
              removeTicker(activeFolderId as string, symbol),
            )
          }
          onHamburger={() => setSidebarOpen((o) => !o)}
          social={social}
          bell={<NotificationBell session={session} social={social} />}
          search={{
            query: search.query,
            results: search.results,
            open: search.open,
            selectedIndex: search.selectedIndex,
            onQueryChange: (q) => {
              search.setQuery(q)
              search.setOpen(true)
            },
            onFocus: () => search.setOpen(true),
            onKey: search.handleKey,
            onSelect: handleAddTicker,
            onClear: search.clear,
            searchRef,
          }}
        />

        <div className="content">
          <Suspense fallback={null}>
            {activeTab === 'intelligence' && <NewsPage />}

            {activeTab === 'market' && (
              <MarketPage
                activeTicker={activeTicker}
                foldersLoading={foldersLoading}
                session={session}
              />
            )}

            {activeTab === 'portfolio' && (
              <PortfolioPage
                activePortfolioId={activePortfolioId}
                holdings={holdings}
                livePrices={livePrices}
                loadingHoldings={loadingHoldings}
                marketFolders={folders}
                saveHolding={saveHolding}
                realizedPnl={portfolioFolders.find((f) => f.id === activePortfolioId)?.realized_pnl}
                removeHolding={removeHolding}
                openConfirmModal={confirm}
              />
            )}

            {activeTab === 'social' && (
              <NetworkPage
                social={social}
                portfolioFolders={portfolioFolders}
                session={session}
                togglePortfolioPrivacy={togglePortfolioPrivacy}
              />
            )}
          </Suspense>
        </div>
      </main>

      <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  )
}
