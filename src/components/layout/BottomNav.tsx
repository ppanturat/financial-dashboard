import { NAV } from '../../app/nav'
import type { Tab } from '../../app/routes'
import styles from './BottomNav.module.css'

/** tab bar at the bottom of the screen below 1024px (the sidebar becomes a drawer there) */
interface BottomNavProps {
  activeTab: Tab
  setActiveTab: (tab: Tab) => void
}

export function BottomNav({ activeTab, setActiveTab }: BottomNavProps) {
  return (
    <nav className={styles.bar} aria-label="Tabs">
      {NAV.map((tab) => {
        const active = activeTab === tab.id
        return (
          <button
            key={tab.id}
            className={`${styles.tab} ${active ? styles.active : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => setActiveTab(tab.id)}
          >
            <tab.icon size={22} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
            <span>{tab.short}</span>
          </button>
        )
      })}
    </nav>
  )
}
