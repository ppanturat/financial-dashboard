import { useState, useEffect } from 'react'
import {
  Download,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { Logo } from '../ui/Logo'
import { NAV } from '../../app/nav'
import styles from './Sidebar.module.css'
import type { Session } from '@supabase/supabase-js'
import type { Tab } from '../../app/routes'
import type { WatchlistFolder } from '../../types/db'

/** a watchlist or portfolio folder; only the fields the sidebar reads */
export interface SidebarFolder {
  id: string | number
  name: string
}

export interface SidebarProps {
  session: Session | null
  activeTab: Tab
  setActiveTab: (tab: Tab) => void
  folders: SidebarFolder[]
  activeFolderId: string | number | null
  fetchingFolders: boolean
  marketFolders?: WatchlistFolder[]
  isOpen: boolean
  onClose: () => void
  onSelectFolder: (folder: SidebarFolder) => void
  onCreateFolder: (name: string) => void
  onImportFolder: (name: string, tickers: string[]) => Promise<unknown>
  onRenameFolder: (id: string | number, name: string) => void
  onDeleteFolder: (id: string | number) => void
  onSignOut: () => void
  collapsed: boolean
  onToggleCollapse: () => void
}

const SHOW_FOLDERS = new Set(['market', 'portfolio'])

/**
 * Left navigation. A fixed column on wide screens; below 1024px it becomes a
 * drawer (opened from the header's menu button) and the tabs move to the
 * bottom tab bar, so the drawer mainly holds folders and the account.
 */
export function Sidebar({
  session,
  activeTab,
  setActiveTab,
  folders,
  activeFolderId,
  fetchingFolders,
  marketFolders,
  isOpen,
  onClose,
  onSelectFolder,
  onCreateFolder,
  onImportFolder,
  onRenameFolder,
  onDeleteFolder,
  onSignOut,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | number | null>(null)
  const [editName, setEditName] = useState('')
  const [newMode, setNewMode] = useState(false)
  const [newName, setNewName] = useState('')
  const [importMode, setImportMode] = useState(false)
  const [importStep, setImportStep] = useState(1)
  const [importTargetFolder, setImportTargetFolder] = useState<WatchlistFolder | null>(null)
  const [importTickers, setImportTickers] = useState<string[]>([])
  const [isImporting, setIsImporting] = useState(false)

  // resets in-progress folder editor/import UI whenever the active tab changes
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setImportMode(false)
    setImportStep(1)
    setImportTargetFolder(null)
    setImportTickers([])
    setNewMode(false)
    setNewName('')
  }, [activeTab])

  const startEdit = (f: SidebarFolder) => {
    setEditingId(f.id)
    setEditName(f.name)
  }
  const commitEdit = (id: string | number) => {
    if (editName.trim()) onRenameFolder(id, editName.trim())
    setEditingId(null)
  }
  const commitNew = () => {
    if (newName.trim()) onCreateFolder(newName.trim())
    setNewMode(false)
    setNewName('')
  }

  const handleStartImport = (mf: WatchlistFolder) => {
    setImportTargetFolder(mf)
    setImportTickers(mf.tickers || [])
    setImportStep(2)
  }
  const toggleImportTicker = (t: string) =>
    setImportTickers((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]))
  const handleConfirmImport = async () => {
    if (!importTargetFolder) return
    setIsImporting(true)
    try {
      await onImportFolder(importTargetFolder.name, importTickers)
      setImportMode(false)
      setImportStep(1)
      setImportTargetFolder(null)
      setImportTickers([])
    } catch (err) {
      alert((err as Error).message)
    } finally {
      setIsImporting(false)
    }
  }

  const showFolders = SHOW_FOLDERS.has(activeTab)
  const email = session?.user?.email ?? ''

  return (
    <aside
      className={`sidebar ${styles.sidebar} ${isOpen ? styles.open : ''} ${collapsed ? styles.collapsed : ''}`}
    >
      <div className={styles.brand}>
        <Logo className={styles.logo} />
        <span className={styles.brandName}>Stock Checker</span>
        <button
          className={styles.collapseBtn}
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
        >
          <PanelLeftClose size={18} aria-hidden="true" />
        </button>
        <button className={styles.closeBtn} onClick={onClose} aria-label="Close menu">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <nav className={styles.navList} aria-label="Main">
        {collapsed && (
          <button
            className={styles.navBtn}
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen size={20} strokeWidth={1.9} aria-hidden="true" />
          </button>
        )}
        {NAV.map((tab) => (
          <button
            key={tab.id}
            className={`${styles.navBtn} ${activeTab === tab.id ? styles.active : ''}`}
            aria-current={activeTab === tab.id ? 'page' : undefined}
            title={collapsed ? tab.label : undefined}
            onClick={() => setActiveTab(tab.id)}
          >
            <tab.icon size={20} strokeWidth={1.9} aria-hidden="true" />
            <span className={styles.label}>{tab.label}</span>
          </button>
        ))}
      </nav>

      {showFolders && (
        <section className={styles.folders}>
          <div className={styles.sectionHead}>
            <span className={styles.sectionLabel}>
              {activeTab === 'market' ? 'Market Folders' : 'Portfolio Folders'}
            </span>
          </div>

          {fetchingFolders ? (
            <p className={styles.muted}>Loading...</p>
          ) : (
            <>
              <ul className={styles.folderList}>
                {folders.map((f) => (
                  <li
                    key={f.id}
                    className={`${styles.folderRow} ${f.id === activeFolderId ? styles.active : ''}`}
                  >
                    {editingId === f.id ? (
                      <input
                        className={styles.input}
                        autoFocus
                        aria-label="Folder name"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onBlur={() => commitEdit(f.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit(f.id)
                          if (e.key === 'Escape') setEditingId(null)
                        }}
                      />
                    ) : (
                      <>
                        <button className={styles.folderBtn} onClick={() => onSelectFolder(f)}>
                          <span className={styles.folderDot} />
                          <span className={styles.folderName}>{f.name}</span>
                        </button>
                        <div className={styles.folderActions}>
                          <button
                            title="Rename"
                            aria-label={`Rename ${f.name}`}
                            onClick={() => startEdit(f)}
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          <button
                            title="Delete"
                            aria-label={`Delete ${f.name}`}
                            onClick={() => onDeleteFolder(f.id)}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>

              {newMode ? (
                <input
                  className={styles.input}
                  autoFocus
                  placeholder="Folder name"
                  aria-label="New folder name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onBlur={commitNew}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitNew()
                    if (e.key === 'Escape') {
                      setNewMode(false)
                      setNewName('')
                    }
                  }}
                />
              ) : importMode ? (
                <div className={styles.importBox}>
                  {importStep === 1 ? (
                    <>
                      <span className={styles.importLabel}>Select Market Folder:</span>
                      <div className={styles.importList}>
                        {marketFolders?.map((mf) => (
                          <button
                            key={mf.id}
                            className={styles.importItem}
                            onClick={() => handleStartImport(mf)}
                          >
                            <span>{mf.name}</span>
                            <span className={styles.muted}>{mf.tickers?.length || 0}</span>
                          </button>
                        ))}
                        {marketFolders?.length === 0 && (
                          <span className={styles.muted}>No market folders found.</span>
                        )}
                      </div>
                      <div className={styles.importActions}>
                        <button className={styles.textBtn} onClick={() => setImportMode(false)}>
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className={styles.importLabel}>
                        Select Tickers from {importTargetFolder?.name}:
                      </span>
                      <div className={styles.importList}>
                        {importTargetFolder?.tickers?.map((t) => (
                          <label key={t} className={styles.importCheck}>
                            <input
                              type="checkbox"
                              checked={importTickers.includes(t)}
                              onChange={() => toggleImportTicker(t)}
                            />
                            {t}
                          </label>
                        ))}
                        {(!importTargetFolder?.tickers ||
                          importTargetFolder.tickers.length === 0) && (
                          <span className={styles.muted}>Empty folder.</span>
                        )}
                      </div>
                      <div className={styles.importActions}>
                        <button
                          className={styles.textBtn}
                          onClick={() => setImportStep(1)}
                          disabled={isImporting}
                        >
                          Back
                        </button>
                        <button
                          className={styles.primaryBtn}
                          onClick={handleConfirmImport}
                          disabled={isImporting}
                        >
                          {isImporting ? 'Importing...' : 'Confirm'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className={styles.folderBtns}>
                  <button className={styles.ghostBtn} onClick={() => setNewMode(true)}>
                    <Plus size={16} aria-hidden="true" /> New Folder
                  </button>
                  {activeTab === 'portfolio' && (
                    <button
                      className={styles.ghostBtn}
                      onClick={() => {
                        setImportMode(true)
                        setImportStep(1)
                      }}
                    >
                      <Download size={16} aria-hidden="true" /> Import
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      <footer className={styles.footer}>
        <div className={styles.account} title={email}>
          <span className={styles.avatar} aria-hidden="true">
            {email.charAt(0).toUpperCase() || '?'}
          </span>
          <span className={styles.email} title={email}>
            {email}
          </span>
        </div>
        <div className={styles.links}>
          <a
            href="https://github.com/ppanturat/financial-dashboard/issues/new"
            target="_blank"
            rel="noreferrer"
          >
            Report Bug
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="https://github.com/ppanturat/financial-dashboard"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </div>
        <button className={styles.signOut} onClick={onSignOut} title="Sign Out">
          <LogOut size={16} aria-hidden="true" />
          <span className={styles.label}>Sign Out</span>
        </button>
      </footer>
    </aside>
  )
}
