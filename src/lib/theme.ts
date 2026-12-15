import { useSyncExternalStore } from 'react'

/* Light / dark theme. The <html data-theme> attribute drives the CSS tokens in
   src/styles/variables.css. An inline script in index.html sets it before the
   first paint, so there is no flash of the wrong theme. Until the user picks a
   theme with the toggle, it follows the system setting. */

export type Theme = 'light' | 'dark'

export const THEME_KEY = 'sc_theme'

const listeners = new Set<() => void>()
const systemDark = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches

function savedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

export function getTheme(): Theme {
  if (typeof document === 'undefined') return 'light'
  const attr = document.documentElement.dataset.theme
  if (attr === 'light' || attr === 'dark') return attr
  return savedTheme() ?? (systemDark() ? 'dark' : 'light')
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
  listeners.forEach((l) => l())
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* private mode: the choice just isn't remembered */
  }
  apply(theme)
}

let watchingSystem = false
function watchSystem() {
  if (watchingSystem || typeof window === 'undefined' || !window.matchMedia) return
  watchingSystem = true
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => {
    if (!savedTheme()) apply(e.matches ? 'dark' : 'light')
  })
}

function subscribe(listener: () => void) {
  watchSystem()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTheme(): [Theme, () => void] {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'light' as Theme)
  return [theme, () => setTheme(theme === 'dark' ? 'light' : 'dark')]
}

/* Colors for SVG and chart props, which take plain values rather than CSS
   variables. Keep in step with variables.css. */
export const CHART_COLORS = {
  light: {
    grid: 'rgba(0,0,0,0.05)',
    tick: '#9ca3af',
    tooltipBg: '#111',
    tooltipLabel: '#9ca3af',
    up: '#16a34a',
    down: '#dc2626',
  },
  dark: {
    grid: 'rgba(255,255,255,0.07)',
    tick: '#8b93a3',
    tooltipBg: '#273043',
    tooltipLabel: '#a3acbb',
    up: '#22c55e',
    down: '#f87171',
  },
} as const

export function useChartColors() {
  const [theme] = useTheme()
  return CHART_COLORS[theme]
}

/* The scoring code in src/features/market returns light-theme hex colors. themeColor()
   swaps a known hex for its CSS token, so it adapts to dark mode. */
const HEX_TOKENS: Record<string, string> = {
  '#16a34a': 'green',
  '#22c55e': 'green-light',
  '#15803d': 'green-text',
  '#ca8a04': 'yellow',
  '#92400e': 'yellow-text',
  '#ea580c': 'orange',
  '#dc2626': 'red',
  '#b91c1c': 'red-text',
  '#6b6a65': 'text-3',
  '#9ca3af': 'gray-light',
  '#6b7280': 'gray',
  '#2563eb': 'blue',
  '#1d4ed8': 'blue-strong',
  '#6366f1': 'indigo',
  '#7c3aed': 'purple',
  '#0891b2': 'cyan',
  '#059669': 'emerald',
  '#b45309': 'amber',
  '#d97706': 'amber-2',
}

export function themeColor(color: string): string {
  const token = HEX_TOKENS[color.toLowerCase()]
  return token ? `var(--${token})` : color
}

/** A color at partial opacity; hexAlpha is the old 2-digit hex suffix ('18', '44'). */
export function alpha(color: string, hexAlpha: string): string {
  const pct = Math.round((parseInt(hexAlpha, 16) / 255) * 100)
  return `color-mix(in srgb, ${themeColor(color)} ${pct}%, transparent)`
}
