// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { RuleBasedAssessmentCard } from './RuleBasedAssessmentCard'

const box = (metrics) => {
  const { getByTestId } = render(
    <RuleBasedAssessmentCard ticker="AAA" metrics={metrics} isEtf={false} loading={false} />,
  )
  return getByTestId('probability-check')
}

describe('Bear vs. Bull Probability Check colour', () => {
  afterEach(cleanup)

  it('is green when the bull case leads', () => {
    // net cash, big FCF, fat margins, fast growth: all bull
    const el = box({ war_chest_ratio: 3, fcf: 10e9, gross_margin: 0.7, revenue_yoy: 0.3 })
    expect(el.dataset.stance).toBe('bull')
    expect(el.style.background).toBe('var(--green-bg)')
    expect(el.textContent).toContain('Bull case leads')
  })

  it('is red when the bear case leads', () => {
    // thin cash, burning cash, slowing growth
    const el = box({ war_chest_ratio: 0.6, fcf: -0.5e9, gross_margin: 0.2, revenue_yoy: 0.01 })
    expect(el.dataset.stance).toBe('bear')
    expect(el.style.background).toBe('var(--red-bg)')
    expect(el.textContent).toContain('Bear case leads')
  })

  it('stays neutral grey when both sides are even', () => {
    const el = box({ war_chest_ratio: 1.5 })
    expect(el.dataset.stance).toBe('neutral')
    expect(el.style.background).toBe('var(--surface-2)')
  })
})

describe('Final Verdict', () => {
  afterEach(cleanup)

  const verdictOf = (metrics) => {
    const { getByText } = render(
      <RuleBasedAssessmentCard ticker="AAA" metrics={metrics} isEtf={false} loading={false} />,
    )
    return getByText('Final Verdict:').parentElement.textContent
  }

  it('sums up the bull and bear points instead of repeating the summary', () => {
    const text = verdictOf({
      war_chest_ratio: 0.6,
      fcf: 10e9,
      gross_margin: 0.45,
      revenue_yoy: 0.06,
    })
    expect(text).toMatch(/Score \d+\/100 from 1 bull, 2 bear and 1 neutral point\./)
    expect(text).toContain('The upside rests on capital generation.')
    expect(text).toContain('The main risks are liquidity & solvency and growth velocity.')
    expect(text).toContain('the risks outweigh the strengths')
    expect(text).not.toContain('pricing power')
  })

  it('calls out a red flag first', () => {
    const text = verdictOf({ fcf: -5e9 })
    expect(text).toContain('is a red flag')
  })
})
