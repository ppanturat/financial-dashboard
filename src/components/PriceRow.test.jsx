// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import { makeQueryWrapper } from '../test/queryWrapper'

vi.mock('../lib/stockSegments', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchFallbackSegment: vi.fn(),
}))

import { fetchFallbackSegment } from '../lib/stockSegments'
import { PriceRow } from './PriceRow'

const row = (ticker, isEtf = false) => (
  <PriceRow
    ticker={ticker}
    isEtf={isEtf}
    currentPrice={10}
    priceChange={1}
    timeframe="1M"
    onTimeframeChange={() => {}}
  />
)

describe('PriceRow sector badge', () => {
  beforeEach(() => {
    fetchFallbackSegment.mockReset()
  })
  afterEach(cleanup)

  it('shows EQUITY until the looked-up sector arrives', async () => {
    let release
    fetchFallbackSegment.mockReturnValue(new Promise((r) => (release = r)))
    render(row('ZZZZ'), { wrapper: makeQueryWrapper() })
    expect(screen.getByText('EQUITY')).toBeTruthy()
    expect(fetchFallbackSegment.mock.calls[0].slice(0, 2)).toEqual(['ZZZZ', false])
    await act(async () => release(['HEALTH']))
    expect(await screen.findByText('HEALTH')).toBeTruthy()
    expect(screen.queryByText('EQUITY')).toBeNull()
  })

  it('keeps the built-in badge when the lookup finds nothing', async () => {
    fetchFallbackSegment.mockResolvedValue([])
    render(row('ZZZZ'), { wrapper: makeQueryWrapper() })
    await act(async () => {})
    expect(screen.getByText('EQUITY')).toBeTruthy()
  })

  it('never shows a sector that belongs to the previous ticker', async () => {
    let releaseOld
    fetchFallbackSegment.mockImplementation((t) =>
      t === 'OLDX' ? new Promise((r) => (releaseOld = r)) : new Promise(() => {}),
    )
    const { rerender } = render(row('OLDX'), { wrapper: makeQueryWrapper() })
    rerender(row('NEWX'))
    await act(async () => releaseOld(['FINANCE']))
    expect(screen.queryByText('FINANCE')).toBeNull()
    expect(screen.getByText('EQUITY')).toBeTruthy()
  })
})
