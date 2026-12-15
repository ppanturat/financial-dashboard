import { Briefcase, ChartLine, Newspaper, Users, type LucideIcon } from 'lucide-react'
import type { Tab } from './routes'

export interface NavItem {
  id: Tab
  label: string
  short: string
  icon: LucideIcon
}

/** the four tabs, shown in the sidebar (wide screens) and the bottom tab bar */
export const NAV: NavItem[] = [
  { id: 'intelligence', label: 'News Feed', short: 'News', icon: Newspaper },
  { id: 'market', label: 'Market View', short: 'Market', icon: ChartLine },
  { id: 'portfolio', label: 'Portfolio', short: 'Portfolio', icon: Briefcase },
  { id: 'social', label: 'Network', short: 'Network', icon: Users },
]
