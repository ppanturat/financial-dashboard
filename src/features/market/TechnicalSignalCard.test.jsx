// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, waitFor, act } from '@testing-library/react'
import { makeQueryWrapper } from '../../test/queryWrapper'

vi.mock('./assessmentEngine', () => ({ evaluateTechnicalSignal: vi.fn() }))

import { evaluateTechnicalSignal } from './assessmentEngine'
import { TechnicalSignalCard } from './TechnicalSignalCard'

const signal = (rsi) => ({
  available: true,
  asOf: '2026-12-14',
  rsiCrossedUp: false,
  aboveSMA50: true,
  volumeSpike: false,
  signal: false,
  rsi,
  sma50: 100,
  currentPrice: 110,
  avgVolume20: 2e6,
  todayVolume: 1.5e6,
})

const show = (props) => {
  const Wrapper = makeQueryWrapper()
  const view = render(<TechnicalSignalCard {...props} />, { wrapper: Wrapper })
  return view
}

describe('TechnicalSignalCard loading', () => {
  beforeEach(() => {
    evaluateTechnicalSignal.mockReset()
  })
  afterEach(cleanup)

  it('shows nothing until the signal is ready, then the card', async () => {
    let release
    evaluateTechnicalSignal.mockReturnValue(new Promise((r) => (release = r)))
    const { container } = show({ ticker: 'AAPL', isEtf: false })
    expect(container.innerHTML).toBe('')
    await act(async () => release(signal(42.5)))
    await waitFor(() => expect(container.textContent).toContain('42.5'))
    expect(evaluateTechnicalSignal).toHaveBeenCalledWith('AAPL')
  })

  it('shows nothing and asks for nothing for an ETF or no ticker', async () => {
    const etf = show({ ticker: 'VOO', isEtf: true })
    const none = show({ ticker: '', isEtf: false })
    await new Promise((r) => setTimeout(r, 20))
    expect(etf.container.innerHTML).toBe('')
    expect(none.container.innerHTML).toBe('')
    expect(evaluateTechnicalSignal).not.toHaveBeenCalled()
  })

  it("hides the previous stock's card while the next one loads", async () => {
    let releaseNvda
    evaluateTechnicalSignal.mockImplementation((t) =>
      t === 'AAPL' ? Promise.resolve(signal(42.5)) : new Promise((r) => (releaseNvda = r)),
    )
    const { container, rerender } = show({ ticker: 'AAPL', isEtf: false })
    await waitFor(() => expect(container.textContent).toContain('42.5'))
    rerender(<TechnicalSignalCard ticker="NVDA" isEtf={false} />)
    await waitFor(() => expect(container.innerHTML).toBe(''))
    await act(async () => releaseNvda(signal(61.2)))
    await waitFor(() => expect(container.textContent).toContain('61.2'))
  })
})

describe('TechnicalSignalCard states', () => {
  afterEach(cleanup)

  it('says when there is not enough data instead of showing three failed checks', async () => {
    evaluateTechnicalSignal.mockResolvedValue({ ...signal(null), available: false, asOf: null })
    const { container } = show({ ticker: 'NEW', isEtf: false })
    await waitFor(() => expect(container.textContent).toContain('No Data'))
    expect(container.textContent).toContain('Not enough daily price history')
    expect(container.textContent).not.toContain('RSI crossed')
  })

  it('names the session the signal is based on', async () => {
    evaluateTechnicalSignal.mockResolvedValue(signal(42.5))
    const { container } = show({ ticker: 'AAPL', isEtf: false })
    await waitFor(() => expect(container.textContent).toContain('42.5'))
    expect(container.textContent).toMatch(/Based on daily closes through .*2026/)
  })
})
