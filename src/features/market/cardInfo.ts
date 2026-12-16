/**
 * "What is this?" text for every Market card and model: what it measures,
 * when to use it, what it can't tell you, and which lens it looks through.
 * The lens explains why two cards can legitimately disagree.
 */
export type Lens =
  'Fundamentals' | 'Price vs. its own history' | 'Short-term momentum' | 'Academic model'

export interface CardInfoText {
  lens: Lens
  measures: string
  useWhen: string
  limits: string
}

export const CARD_INFO = {
  summary: {
    lens: 'Fundamentals',
    measures:
      'A 0–100 score from the five key metrics (balance sheet, cash generation, gross margin, forward P/E, revenue growth), each rated by the same bands that colour their tiles. Cash generation and margin count 25% each, growth 20%, balance sheet and valuation 15% each.',
    useWhen:
      'you want one headline for the quality of the business. Start here, then read the other cards for context.',
    limits:
      "It doesn't look at the price chart, momentum or industry norms, and a metric rated a major risk keeps the verdict from turning green however high the score is.",
  },
  bullBear: {
    lens: 'Fundamentals',
    measures:
      'The same five ratings as the score, sorted into strengths (Bull), neutral points, weak spots (Bear) and major risks.',
    useWhen: 'you want to see which metrics drive the score up or hold it back.',
    limits:
      'The box colour follows the verdict, which weights each point by importance, so one strong cash-flow point can outweigh two small weak spots.',
  },
  valuation: {
    lens: 'Price vs. its own history',
    measures: "Today's trailing P/E against the median of the stock's own past quarter-end P/Es.",
    useWhen:
      'you want to know if the stock is cheap or expensive compared with how the market has usually priced it.',
    limits:
      'A stock can be cheap for itself and still expensive overall (or the reverse), so this can disagree with the Valuation rating in the score. It needs profits, so loss-makers get no badge.',
  },
  technical: {
    lens: 'Short-term momentum',
    measures:
      'Whether three things happen together: RSI crossing back above 30, the price above its 50-day average, and volume at least 10% above normal.',
    useWhen:
      'you already like the business and are looking for a moment when selling pressure is easing.',
    limits:
      'It says nothing about the business itself, fires rarely, and "No Signal" is the normal state, not a warning.',
  },
  altman: {
    lens: 'Academic model',
    measures:
      "Altman's Z-Score: five balance-sheet and income ratios combined into one bankruptcy-risk number.",
    useWhen: 'you want a second opinion on financial distress, especially for indebted companies.',
    limits:
      'It was built for manufacturers. Banks, insurers and asset-light tech firms often score oddly, and it is not part of the 0–100 score.',
  },
  piotroski: {
    lens: 'Academic model',
    measures:
      "Piotroski's F-Score: nine pass/fail tests on whether profitability, leverage and efficiency improved over the last year.",
    useWhen: 'you want to know if the business is getting stronger or weaker, year on year.',
    limits:
      'It measures change, not level: a great company that held steady can score lower than a weak one that improved. Not part of the 0–100 score.',
  },
  beneish: {
    lens: 'Academic model',
    measures:
      "Beneish's M-Score: eight ratios that spot patterns often seen when companies inflate their earnings.",
    useWhen:
      'a company looks too good to be true and you want a check on the quality of its reported numbers.',
    limits:
      'It is a statistical flag, not proof of fraud. Fast-growing or acquisitive companies can trip it innocently. Not part of the 0–100 score.',
  },
  adoption: {
    lens: 'Fundamentals',
    measures:
      'Whether revenue growth is slow (under 15%) while R&D spending is larger than gross profit.',
    useWhen: 'checking whether heavy R&D spending is turning into sales.',
    limits:
      'It only fires for heavy R&D spenders. Silence means the rule did not apply, not that all is well.',
  },
  redFlag: {
    lens: 'Fundamentals',
    measures: 'Cash runway: how many years of cash the company has at its current burn rate.',
    useWhen: 'a company is burning cash and you want to know how soon it may need new money.',
    limits:
      'It assumes the burn rate stays the same, and it passes any company with positive free cash flow.',
  },
} satisfies Record<string, CardInfoText>

export type CardInfoId = keyof typeof CARD_INFO
