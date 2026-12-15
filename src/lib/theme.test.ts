// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { alpha, getTheme, setTheme, themeColor, THEME_KEY } from './theme'

describe('theme', () => {
  afterEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
  })

  it('setTheme applies and remembers the choice', () => {
    setTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(getTheme()).toBe('dark')
  })

  it('falls back to the saved choice when the attribute is missing', () => {
    localStorage.setItem(THEME_KEY, 'dark')
    expect(getTheme()).toBe('dark')
  })

  it('maps known scoring hexes to tokens and leaves others alone', () => {
    expect(themeColor('#16a34a')).toBe('var(--green)')
    expect(themeColor('#DC2626')).toBe('var(--red)')
    expect(themeColor('var(--accent)')).toBe('var(--accent)')
    expect(themeColor('#123456')).toBe('#123456')
  })

  it('alpha turns a hex suffix into a color-mix percentage', () => {
    expect(alpha('#16a34a', '44')).toBe('color-mix(in srgb, var(--green) 27%, transparent)')
  })
})
