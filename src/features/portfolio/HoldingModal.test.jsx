// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { makeQueryWrapper } from '../../test/queryWrapper'
import { HoldingModal } from './HoldingModal'

const respond = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) })

function open(props = {}) {
  const onSave = vi.fn()
  const onClose = vi.fn()
  render(
    <HoldingModal
      isOpen
      holding={null}
      marketFolders={[{ id: 1, name: 'Tech', tickers: ['NVDA'] }]}
      onClose={onClose}
      onSave={onSave}
      {...props}
    />,
    { wrapper: makeQueryWrapper() },
  )
  return { onSave, onClose }
}

const searchBox = () => screen.getByPlaceholderText('Search (e.g. MSFT, AAPL)…')
const tickerBox = () => screen.getByPlaceholderText('Select a ticker above')

describe('HoldingModal ticker search', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('shows Searching… straight away, then the matches', async () => {
    fetch.mockReturnValue(respond({ results: [{ symbol: 'MSFT', shortname: 'Microsoft' }] }))
    open()
    fireEvent.change(searchBox(), { target: { value: 'msft' } })
    expect(screen.getByText('Searching…')).toBeTruthy()
    expect(await screen.findByText('Microsoft')).toBeTruthy()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][0]).toMatch(/\/search\/MSFT$/)
  })

  it('says when nothing matches', async () => {
    fetch.mockReturnValue(respond({ results: [] }))
    open()
    fireEvent.change(searchBox(), { target: { value: 'qqqqq' } })
    expect(await screen.findByText('No matches found.')).toBeTruthy()
  })

  it('treats a failed search as no matches', async () => {
    fetch.mockRejectedValue(new Error('offline'))
    open()
    fireEvent.change(searchBox(), { target: { value: 'msft' } })
    expect(await screen.findByText('No matches found.')).toBeTruthy()
  })

  it('fills the ticker and clears the search when a match is picked', async () => {
    fetch.mockReturnValue(respond({ results: [{ symbol: 'MSFT', shortname: 'Microsoft' }] }))
    open()
    fireEvent.change(searchBox(), { target: { value: 'msft' } })
    fireEvent.click(await screen.findByText('Microsoft'))
    expect(tickerBox().value).toBe('MSFT')
    expect(searchBox().value).toBe('')
    expect(screen.queryByText('Microsoft')).toBeNull()
    expect(screen.getByText('Or pick from your watchlists')).toBeTruthy()
  })

  it('saves the picked ticker with the numbers entered', async () => {
    const { onSave, onClose } = open()
    fireEvent.click(screen.getByText('NVDA'))
    fireEvent.change(screen.getAllByPlaceholderText('0.00')[0], { target: { value: '2' } })
    fireEvent.change(screen.getAllByPlaceholderText('0.00')[1], { target: { value: '150.5' } })
    fireEvent.click(screen.getByText('Save Holding'))
    expect(onSave).toHaveBeenCalledWith(undefined, 'NVDA', 2, 150.5)
    expect(onClose).toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not search for an existing holding', () => {
    open({ holding: { id: 7, ticker: 'AAPL', amount: 1, buy_price: 100 } })
    expect(screen.queryByPlaceholderText('Search (e.g. MSFT, AAPL)…')).toBeNull()
    expect(tickerBox().value).toBe('AAPL')
  })
})
