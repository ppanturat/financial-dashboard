/** response shapes of the FastAPI backend (see backend/ and tests/backend/snapshots/) */

export type QuoteType = 'EQUITY' | 'ETF' | (string & {})
export type Timeframe = '1W' | '1M' | '6M' | '1Y' | 'ALL'

export interface Metrics {
  war_chest_ratio: number | null
  fcf: number | null
  gross_margin: number | null
  operating_margin: number | null
  net_margin: number | null
  forward_pe: number | null
  trailing_pe: number | null
  ps_ratio: number | null
  pb_ratio: number | null
  revenue_yoy: number | null
  earnings_yoy: number | null
  debt_to_equity: number | null
  current_ratio: number | null
  roe: number | null
  roa: number | null
  short_ratio: number | null
  insider_pct: number | null
  institution_pct: number | null
  total_cash: number | null
  total_debt: number | null
  revenue: number | null
  research_development: number | null
  gross_profit: number | null
}

export interface AltmanInputs {
  total_assets: number
  total_liabilities: number
  retained_earnings: number
  working_capital: number
  ebit: number
  market_cap: number
  total_revenue: number
}

export interface PiotroskiInputs {
  net_income: number
  net_income_prior: number
  total_assets: number
  total_assets_prior: number
  /** total assets two years back, for beginning-of-year ratios; null if yfinance lacks it */
  total_assets_prior2?: number | null
  operating_cash_flow: number
  long_term_debt: number
  long_term_debt_prior: number
  current_assets: number
  current_assets_prior: number
  current_liabilities: number
  current_liabilities_prior: number
  shares_outstanding: number
  shares_outstanding_prior: number
  gross_margin: number
  gross_margin_prior: number
  asset_turnover: number
  asset_turnover_prior: number
}

export interface BeneishInputs {
  net_receivables: number
  net_receivables_prior: number
  sales: number
  sales_prior: number
  cogs: number
  cogs_prior: number
  current_assets: number
  current_assets_prior: number
  ppe: number
  ppe_prior: number
  depreciation: number
  depreciation_prior: number
  sga_expense: number
  sga_expense_prior: number
  total_assets: number
  total_assets_prior: number
  current_liabilities: number
  current_liabilities_prior: number
  long_term_debt: number
  long_term_debt_prior: number
  net_income: number
  cash_flow_from_ops: number
}

export interface ChartPoint {
  timestamp: string
  price: number
}

export interface StockData {
  quoteType: QuoteType
  sector: string | null
  chart: ChartPoint[]
  metrics: Metrics | null
  description: string
  altman_inputs: AltmanInputs | null
  piotroski_inputs: PiotroskiInputs | null
  beneish_inputs: BeneishInputs | null
}

export interface SearchQuote {
  symbol: string
  quoteType: string
  shortname?: string
  longname?: string
  exchange?: string
  [key: string]: unknown
}

export interface EtfHolding {
  ticker: string
  weight: number
  name: string | null
}

export interface Technicals {
  dates: string[]
  closes: (number | null)[]
  volumes: number[]
}

export interface NewsItem {
  title: string
  source: string
  publishedAt: string | number | null
  url: string
  summary: string
}

export interface Valuation {
  ticker: string
  current_forward_pe?: number | null
  /** today's price / latest trailing-12-month EPS */
  current_pe?: number | null
  /** past quarter-end trailing P/Es behind historical_median_pe */
  history_points?: number | null
  historical_median_pe?: number | null
  discount_pct?: number | null
  valuation_flag?: 'Deep Discount' | 'Heavy Premium' | 'Fair Value' | null
  error?: string
}

/** closing prices for the portfolio growth chart, oldest first */
export interface HistoryPoint {
  t: string
  c: number
}

export type HistoryRange = '1D' | '1W' | '1M' | '3M' | '1Y'

export interface Macro {
  ticker?: string
  current_price?: number | null
  dma200?: number | null
  dma_deviation?: number | null
  rsi14?: number | null
  fear_greed_score?: number
  label?: string
  severity?: string
  error?: string
}

export type StatementRecords = Record<string, Record<string, number | null>>

export interface Financials {
  ticker: string
  forward_pe?: number | null
  trailing_pe?: number | null
  income_stmt?: StatementRecords | []
  balance_sheet?: StatementRecords | []
  cash_flow?: StatementRecords | []
  error?: string
}
