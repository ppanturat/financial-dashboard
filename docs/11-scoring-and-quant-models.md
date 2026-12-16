# Scoring and Quant Models

Every score in the app is a fixed, deterministic rule over numbers from Yahoo Finance. There is no AI. The rules run in the browser (`src/features/market/`), so they can be tested without the backend. None of this is financial advice.

## The 0–100 score

`metricsSummary.ts` → `generateMetricsSummary()`. The Metrics Summary card and the Quantitative Assessment card both read it, so they always agree.

### One source of truth: `ratings.ts`

Every good/bad judgment on a metric comes from the bands in `ratings.ts` (`rate(key, value)`). Each band gives a label, a tone and, for the five scored metrics, the sub-score below. The tone decides the colour everywhere:

| Tone | Metric tile | Metrics Summary | Bull vs. Bear point |
|---|---|---|---|
| good | green | green | Bull |
| ok | plain | plain | Neutral |
| watch | yellow | yellow | Bear |
| bad | red | red | Risk (major risk) |

The tile tooltips' scale text is generated from the same bands (`scaleFor(key)`), and `ratings.test.jsx` checks that the tile, the Summary and the Bull vs. Bear box agree for a value in every band. Trailing P/E uses the forward P/E bands; P/B and institutional ownership are shown but not rated.

Five metrics each map to a 0–100 sub-score through fixed bands. The score is their weighted average, using only the metrics that are available.

| Metric | Weight | Bands (value → sub-score) |
|---|---|---|
| War chest ratio (cash ÷ debt) | 15% | ≥ 3 → 95 · ≥ 1.5 → 80 · ≥ 1 → 65 · ≥ 0.7 → 50 · ≥ 0.5 → 35 · ≥ 0.2 → 20 · below → 8 |
| Free cash flow ($B) | 25% | ≥ 20 → 98 · ≥ 5 → 88 · ≥ 1 → 75 · ≥ 0.1 → 60 · ≥ 0 → 45 · ≥ −0.5 → 30 · ≥ −2 → 15 · below → 5 |
| Gross margin (%) | 25% | ≥ 70 → 95 · ≥ 50 → 82 · ≥ 35 → 65 · ≥ 20 → 48 · ≥ 10 → 30 · ≥ 0 → 15 · below → 5 |
| Forward P/E | 15% | ≤ 0, or missing with a negative net margin ("Loss-Making") → 20 · < 10 → 88 · < 15 → 80 · < 20 → 68 · < 30 → 55 · < 40 → 40 · < 60 → 25 · above → 10 |
| Revenue growth YoY (%) | 20% | ≥ 50 → 98 · ≥ 25 → 88 · ≥ 15 → 75 · ≥ 8 → 60 · ≥ 3 → 48 · ≥ 0 → 35 · ≥ −10 → 20 · below → 8 |

**Verdict.** The verdict uses the score and how many of the three critical metrics (war chest ratio, free cash flow, gross margin) landed in a red band:

| Verdict | Score | Red flags allowed |
|---|---|---|
| Strong Buy Signal | ≥ 80 | 0 |
| Positive Outlook | ≥ 70 | ≤ 1 |
| Mixed but Stable | ≥ 55 | ≤ 1 |
| Proceed with Caution | ≥ 40 | ≤ 2 |
| High Risk | any | all 3 |
| Below Average | otherwise | |

A metric rated **bad** (major risk) also caps the verdict: a score of 70 or more with a major risk shows **Mixed but Stable**, not a green verdict, and the text names the metric. The Bear vs. Bull box takes its colour from the verdict (green → bull, neutral → mixed, yellow/red → bear), so the two can't disagree.

### Different lenses

The Valuation badge (P/E against the stock's own history), the Technical trigger (short-term momentum) and the quant models look at different things from the score, so they can legitimately disagree with it. Each section shows a lens tag, and every card has a "What is this?" row (`cardInfo.ts`) saying what it measures, when to use it and what it can't tell you.

The exact band labels and wording are in the source; the tests in `metricsSummary.test.js` and `ratings.test.jsx` pin the boundaries.

## Rule-based checks (`assessmentEngine.ts`)

- **Adoption Reality Check:** revenue growth below 15% with R&D spend above gross profit is a "high-risk science project"; growth between 0 and 15% is a slow-adoption warning; shrinking revenue is a negative signal. Growth of 15% or more passes.
- **Terminal Red Flag:** cash runway = total cash ÷ |negative free cash flow|. A runway under 1.5 years is a red flag; under 3 years is a warning. Companies with positive FCF pass.
- **Technical trigger:** true only when all three hold:
  1. the 14-day RSI (Wilder smoothing) crossed from below 30 to 30 or above within the last 3 trading days,
  2. the price is above its 50-day simple moving average,
  3. today's volume is at least 110% of the trailing 20-day average.

## Quant models

The backend (`backend/quant.py`) pulls the raw line items from the last two annual statements. The frontend computes the models (`assessmentEngine.ts`). If a required line item is missing, the card doesn't render; nothing is estimated. ETFs show no quant cards.

### Altman Z-Score (bankruptcy risk, one period)

```
Z = 1.2·A + 1.4·B + 3.3·C + 0.6·D + 1.0·E

A = working capital / total assets
B = retained earnings / total assets
C = EBIT / total assets
D = market cap / total liabilities
E = revenue / total assets
```

Zones: **Z > 2.99** safe · **1.81–2.99** grey · **< 1.81** distress. This is Altman's original model for public manufacturers, so it's less meaningful for banks and other financials.

### Piotroski F-Score (fundamental strength, 0–9)

One point for each test that passes, current year against prior year:

| # | Test |
|---|---|
| 1 | ROA > 0 |
| 2 | Operating cash flow > 0 |
| 3 | ROA higher than last year |
| 4 | Operating cash flow > net income (earnings quality) |
| 5 | Long-term debt ÷ assets lower than last year (passes when there's no long-term debt in either year) |
| 6 | Current ratio higher than last year |
| 7 | No new shares issued |
| 8 | Gross margin higher than last year |
| 9 | Asset turnover higher than last year |

Following Piotroski (2000), ROA and asset turnover use beginning-of-year assets, and leverage uses average assets, when a third balance sheet is available. Otherwise both years use year-end assets, so the comparison stays like for like. Net income is income before extraordinary items.

Tiers: **8–9** strong · **6–7** above average · **4–5** average · **3** below average · **0–2** weak.

### Beneish M-Score (earnings manipulation risk)

```
M = −4.84 + 0.920·DSRI + 0.528·GMI + 0.404·AQI + 0.892·SGI
          + 0.115·DEPI − 0.172·SGAI + 4.679·TATA − 0.327·LVGI
```

| Index | Meaning |
|---|---|
| DSRI | days' sales in receivables, this year vs last |
| GMI | gross margin last year ÷ this year (above 1 = margins worsening) |
| AQI | asset quality: 1 − (current assets + net PP&E) ÷ total assets, this year vs last |
| SGI | sales growth |
| DEPI | depreciation rate last year ÷ this year (above 1 = slowing depreciation) |
| SGAI | SG&A ÷ sales, this year vs last |
| TATA | (net income from continuing operations − operating cash flow) ÷ total assets |
| LVGI | (current liabilities + long-term debt) ÷ total assets, this year vs last |

**M > −1.78** is flagged as a likely manipulator; **M ≤ −1.78** as unlikely.

## Fear & Greed gauge (`backend/routers/market.py`)

A simple two-factor gauge on VOO (S&P 500), not CNN's seven-factor index:

```
DMA part = clamp(50 + (price vs 200-day average ÷ 15%) × 50, 0, 100)
RSI part = clamp((RSI14 − 30) ÷ 40 × 100, 0, 100)
score    = round(0.6 × DMA part + 0.4 × RSI part)
```

Labels:

- **Extreme Greed:** price is more than 15% above its 200-day average, or RSI > 75.
- **Extreme Fear:** price is more than 15% below, or RSI < 30.
- Otherwise by score: **≥ 65** Greed · **≥ 50** Neutral-Bullish · **≥ 35** Neutral-Bearish · below 35 Fear.
