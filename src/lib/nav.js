import { Briefcase, ChartLine, Newspaper, Users } from 'lucide-react'

/** the four tabs, shown in the sidebar (wide screens) and the bottom tab bar */
export const NAV = [
  { id: 'intelligence', label: 'News Feed', short: 'News', icon: Newspaper },
  { id: 'market', label: 'Market View', short: 'Market', icon: ChartLine },
  { id: 'portfolio', label: 'Portfolio', short: 'Portfolio', icon: Briefcase },
  { id: 'social', label: 'Network', short: 'Network', icon: Users },
]
