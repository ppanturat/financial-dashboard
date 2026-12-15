// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, waitFor, act } from '@testing-library/react'
import { makeQueryWrapper } from '../test/queryWrapper'

vi.mock('../lib/assessmentEngine', () => ({ evaluateTechnicalSignal: vi.fn() }))

import { evaluateTechnicalSignal } from '../lib/assessmentEngine'
import { TechnicalSignalCard } from './TechnicalSignalCard'

const signal = (rsi) => ({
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
