import { useState, useRef, useEffect, lazy, Suspense } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { supabase } from './lib/supabaseClient'
import { useAuth } from './hooks/useAuth'
import { useFolders } from './hooks/useFolders'
import { usePortfolio } from './hooks/usePortfolio'
import { useSearch } from './hooks/useSearch'
import { useModal } from './hooks/useModal'
import { useSocial } from './hooks/useSocial'

import { AuthPage } from './pages/AuthPage'
import { SetNewPasswordPage } from './pages/SetNewPasswordPage'

// each tab is its own chunk, so the sign-in page and the first tab load
// without the code (and chart library) of every other tab
const MarketView = lazy(() => import('./pages/MarketView').then((m) => ({ default: m.MarketView })))
const PortfolioView = lazy(() =>
  import('./pages/PortfolioView').then((m) => ({ default: m.PortfolioView })),
)
const SocialView = lazy(() => import('./pages/SocialView').then((m) => ({ default: m.SocialView })))
const GlobalIntelligence = lazy(() =>
  import('./pages/GlobalIntelligence').then((m) => ({ default: m.GlobalIntelligence })),
)

import { Sidebar } from './components/Sidebar'
import { Header } from './components/Header'
import { ConfirmModal } from './components/ConfirmModal'

import { parseRoute, stockPath, tabPath } from './lib/routes'
import './App.css'

export default function App() {
  const {
    session,
    loading: authLoading,
    signIn,
    signUp,
    signOut,
    resetPassword,
    passwordRecovery,
    updatePassword,
  } = useAuth()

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
    ((folderId, isPublic) => {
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
  const setActiveTab = (tab) => {
    if (tab !== activeTab) navigate(tabPath(tab, lastTicker))
  }
  // updates the remembered ticker; only changes the URL on the market tab
  const setActiveTicker = (ticker, { replace = false, showMarket = false } = {}) => {
    setLastTicker(ticker)
    if (activeTab === 'market' || showMarket) navigate(stockPath(ticker), { replace })
  }

  const [activeFolderId, setActiveFolderId] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sc_sidebar_collapsed') === 'true'
    } catch {
      return false
    }
  })

  const { modal, confirm, close: closeModal, execute: executeModal } = useModal()
  const search = useSearch()
  const social = useSocial(session)
  const searchRef = useRef(null)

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
    const fn = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) search.close()
    }
    document.addEventListener('mousedown', fn)
    return () => document.removeEventListener('mousedown', fn)
  }, [])

  // The collapsed-rail sidebar (64px icon-only rail + floating expand
  // button) is a desktop-only affordance — on mobile the sidebar is already
  // an off-canvas drawer (see responsive.css's translateX-based .sidebar
  // rules below 768px), toggled by the hamburger, not the collapse rail.
  // A `sidebarCollapsed=true` state persisted from a previous desktop
  // session would otherwise squeeze that drawer down to 64px wide with an
  // expand button clipped/hidden by the drawer's own overflow, making it
  // impossible to get the sidebar back to full width on mobile. Force it
  // off whenever the viewport drops into mobile territory.
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)')
    const applyMobileState = (e) => {
      if (e.matches) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSidebarCollapsed(false)
      }
    }
    applyMobileState(mq)
    mq.addEventListener('change', applyMobileState)
    return () => mq.removeEventListener('change', applyMobileState)
  }, [])

  const handleToggleCollapse = () => {
    setSidebarCollapsed((c) => {
      const next = !c
      try {
        localStorage.setItem('sc_sidebar_collapsed', String(next))
      } catch {
        /* private browsing / quota exceeded — non-critical, ignore */
      }
      return next
    })
  }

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
  const handleSelectFolder = (folder) => {
    if (isMarket) {
      setActiveFolderId(folder.id)
      setActiveTicker(folder.tickers[0] ?? '')
    } else {
      setActivePortfolioId(folder.id)
    }
    setSidebarOpen(false)
  }

  const handleCreateFolder = (name) => (isMarket ? createFolder(name) : createPortfolioFolder(name))

  const handleRenameFolder = (id, name) =>
    confirm('Rename Folder', `Rename to "${name}"?`, () =>
      isMarket ? renameFolder(id, name) : renamePortfolioFolder(id, name),
    )

  const handleDeleteFolder = (id) =>
    confirm('Delete Folder', 'Permanently delete this folder?', () => {
      if (isMarket) {
        deleteFolder(id)
        if (activeFolderId === id) setActiveFolderId(null)
      } else {
        deletePortfolioFolder(id)
        if (activePortfolioId === id) setActivePortfolioId(null)
      }
    })

  const handleAddTicker = async (symbol) => {
    // adding from the portfolio tab switches to Market View, as before
    const showMarket = activeTab === 'portfolio'
    if (showMarket) setActiveTab('market')
    let fid = activeFolderId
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
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleCollapse}
        session={session}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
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
          tickers={activeTab === 'market' ? (activeFolder?.tickers ?? []) : []}
          activeTicker={activeTicker}
          onSelectTicker={setActiveTicker}
          onRemoveTicker={(symbol) =>
            confirm('Remove Asset', `Remove ${symbol}?`, () => removeTicker(activeFolderId, symbol))
          }
          onHamburger={() => setSidebarOpen((o) => !o)}
          social={social}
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
            {activeTab === 'intelligence' && <GlobalIntelligence />}

            {activeTab === 'market' && (
              <MarketView activeTicker={activeTicker} foldersLoading={foldersLoading} />
            )}

            {activeTab === 'portfolio' && (
              <PortfolioView
                activePortfolioId={activePortfolioId}
                holdings={holdings}
                livePrices={livePrices}
                loadingHoldings={loadingHoldings}
                marketFolders={folders}
                saveHolding={saveHolding}
                removeHolding={removeHolding}
                openConfirmModal={confirm}
              />
            )}

            {activeTab === 'social' && (
              <SocialView
                social={social}
                portfolioFolders={portfolioFolders}
                session={session}
                togglePortfolioPrivacy={togglePortfolioPrivacy}
              />
            )}
          </Suspense>
        </div>
      </main>
    </div>
  )
}
