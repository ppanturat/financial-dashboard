// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { makeQueryWrapper } from '../../test/queryWrapper'

vi.mock('../../lib/api', () => ({ api: { search: vi.fn() } }))

import { api } from '../../lib/api'
import { useSearch } from './useSearch'

const quotes = (...symbols) => ({
  results: symbols.map((symbol) => ({ symbol, shortname: symbol })),
})
const setup = () => renderHook(() => useSearch(), { wrapper: makeQueryWrapper() })
const key = (k) => ({ key: k, preventDefault: vi.fn() })

describe('useSearch', () => {
  beforeEach(() => {
    api.search.mockReset()
  })

  it('searches the upper-cased, trimmed query after a short pause', async () => {
    api.search.mockResolvedValue(quotes('AAPL', 'AAPU'))
    const { result } = setup()
    act(() => result.current.setQuery(' aap '))
    expect(api.search).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(result.current.results.map((r) => r.symbol)).toEqual(['AAPL', 'AAPU']),
    )
    expect(api.search).toHaveBeenCalledTimes(1)
    expect(api.search.mock.calls[0][0]).toBe('AAP')
  })

  it('only searches the last value when typing quickly', async () => {
    api.search.mockResolvedValue(quotes('MSFT'))
    const { result } = setup()
    act(() => result.current.setQuery('m'))
    act(() => result.current.setQuery('ms'))
    act(() => result.current.setQuery('msf'))
    await waitFor(() => expect(result.current.results).toHaveLength(1))
    expect(api.search).toHaveBeenCalledTimes(1)
    expect(api.search.mock.calls[0][0]).toBe('MSF')
  })

  it('does not search a blank query and empties the results', async () => {
    api.search.mockResolvedValue(quotes('MSFT'))
    const { result } = setup()
    act(() => result.current.setQuery('msft'))
    await waitFor(() => expect(result.current.results).toHaveLength(1))
    act(() => result.current.setQuery('   '))
    expect(result.current.results).toEqual([])
    await new Promise((r) => setTimeout(r, 350))
    expect(api.search).toHaveBeenCalledTimes(1)
  })

  it('shows no results when the search fails', async () => {
    api.search.mockRejectedValue(new Error('boom'))
    const { result } = setup()
    act(() => result.current.setQuery('zzz'))
    await waitFor(() => expect(api.search).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(result.current.results).toEqual([])
  })

  it('moves the highlight with the arrow keys and picks it with Enter', async () => {
    api.search.mockResolvedValue(quotes('AAPL', 'AAPU'))
    const onSelect = vi.fn()
    const { result } = setup()
    act(() => result.current.setQuery('aap'))
    await waitFor(() => expect(result.current.results).toHaveLength(2))
    act(() => result.current.handleKey(key('ArrowDown'), onSelect))
    act(() => result.current.handleKey(key('ArrowDown'), onSelect))
    act(() => result.current.handleKey(key('ArrowDown'), onSelect))
    expect(result.current.selectedIndex).toBe(1)
    act(() => result.current.handleKey(key('ArrowUp'), onSelect))
    expect(result.current.selectedIndex).toBe(0)
    act(() => result.current.handleKey(key('Enter'), onSelect))
    expect(onSelect).toHaveBeenCalledWith('AAPL')
    expect(result.current.query).toBe('')
    expect(result.current.results).toEqual([])
    expect(result.current.selectedIndex).toBe(-1)
  })

  it('Enter with nothing highlighted picks the typed text', async () => {
    const onSelect = vi.fn()
    api.search.mockResolvedValue(quotes('AAPL'))
    const { result } = setup()
    act(() => result.current.setQuery(' nvda '))
    act(() => result.current.handleKey(key('Enter'), onSelect))
    expect(onSelect).toHaveBeenCalledWith('nvda')
  })

  it('clears the highlight when new results arrive', async () => {
    api.search.mockResolvedValueOnce(quotes('AAPL', 'AAPU')).mockResolvedValueOnce(quotes('AMD'))
    const { result } = setup()
    act(() => result.current.setQuery('aap'))
    await waitFor(() => expect(result.current.results).toHaveLength(2))
    act(() => result.current.handleKey(key('ArrowDown'), vi.fn()))
    expect(result.current.selectedIndex).toBe(0)
    act(() => result.current.setQuery('amd'))
    await waitFor(() => expect(result.current.results.map((r) => r.symbol)).toEqual(['AMD']))
    expect(result.current.selectedIndex).toBe(-1)
  })

  it('Escape closes the dropdown', () => {
    const { result } = setup()
    act(() => result.current.setOpen(true))
    act(() => result.current.handleKey(key('Escape'), vi.fn()))
    expect(result.current.open).toBe(false)
  })
})
