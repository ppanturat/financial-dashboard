export const METRIC_DEFS = [
  {
    key: 'war_chest_ratio',
    label: 'War Chest Ratio',
    type: 'raw',
    category: 'Financial Health',
    primary: true,
    meaning:
      'Cash ÷ Total Debt. Measures how many times a company can cover its entire debt load using cash on hand. A ratio above 1 means the company has more cash than debt — it is net-cash positive.',
    useWhen:
      'you want to know if the company could pay off its debt with cash on hand. Less useful for banks and utilities, which run on debt by design.',
  },
  {
    key: 'fcf',
    label: 'Free Cash Flow',
    type: 'curr',
    category: 'Financial Health',
    primary: true,
    meaning:
      'Cash remaining after all operating expenses and capital expenditures. This is the "real" profit — money that can be used to buy back shares, pay dividends, make acquisitions, or reduce debt. Positive FCF means the business funds itself.',
    useWhen:
      'you want to know if the business funds itself. A negative number is normal for early-stage growth companies, so check Cash Runway next.',
  },
  {
    key: 'gross_margin',
    label: 'Gross Margin',
    type: 'pct',
    category: 'Profitability',
    primary: true,
    meaning:
      '(Revenue − Cost of Goods Sold) ÷ Revenue. The percentage of each dollar of revenue kept after direct production costs. High gross margins signal pricing power and a competitive moat. Software companies often exceed 70%. Physical goods are typically 20–40%.',
    useWhen:
      'comparing pricing power between companies in the same industry. Software and retail have very different normal ranges.',
  },
  {
    key: 'forward_pe',
    label: 'Forward P/E',
    type: 'raw',
    category: 'Valuation',
    primary: true,
    meaning:
      "Stock price ÷ next 12-month estimated earnings per share. Tells you how much the market is paying for each dollar of future profit. A low P/E can signal undervaluation or low expected growth. A high P/E reflects growth expectations — but also high risk if those expectations aren't met.",
    useWhen:
      "judging how much you pay for next year's expected profit. Compare with peers and with the stock's own history (Valuation badge). It says nothing for loss-makers.",
  },
  {
    key: 'revenue_yoy',
    label: 'Revenue YoY',
    type: 'pct',
    category: 'Growth',
    primary: true,
    meaning:
      "Year-over-year percentage change in total revenue. The most direct measure of demand for a company's products or services. Sustained revenue growth above 15% is considered hypergrowth. Below 0% indicates demand destruction.",
    useWhen:
      'checking whether demand is growing. Pair it with margins: growth that loses more money each year is not the same as profitable growth.',
  },
  {
    key: 'operating_margin',
    label: 'Operating Margin',
    type: 'pct',
    category: 'Profitability',
    meaning:
      'Operating Income ÷ Revenue. The percentage of revenue left after all operating costs (salaries, rent, R&D, marketing) but before interest and taxes. Shows how efficiently management runs the core business.',
    useWhen: 'you want to see how efficiently the core business runs before interest and taxes.',
  },
  {
    key: 'net_margin',
    label: 'Net Margin',
    type: 'pct',
    category: 'Profitability',
    meaning:
      'Net Income ÷ Revenue. The percentage of revenue that becomes profit after every expense including taxes and interest. The "bottom line" of profitability. Varies widely by industry.',
    useWhen: 'checking what share of every sale ends up as profit after all costs.',
  },
  {
    key: 'trailing_pe',
    label: 'Trailing P/E',
    type: 'raw',
    category: 'Valuation',
    meaning:
      'Stock price ÷ actual earnings per share over the last 12 months. Unlike forward P/E, this uses real reported earnings rather than estimates — less optimistic but more reliable. Useful for comparing against the forward P/E to gauge market expectations.',
    useWhen:
      'you want a P/E based on real reported earnings rather than estimates. A forward P/E well below it means analysts expect profit to grow.',
  },
  {
    key: 'ps_ratio',
    label: 'P/S Ratio',
    type: 'raw',
    category: 'Valuation',
    meaning:
      'Price ÷ Sales (Revenue) per share. Most useful for companies without profits yet. Tells you how much the market values each dollar of revenue. Common for early-stage tech companies where earnings are negative. A low P/S means the market undervalues the revenue base.',
    useWhen: "valuing a company that has no profits yet, where P/E doesn't work.",
  },
  {
    key: 'pb_ratio',
    label: 'P/B Ratio',
    type: 'raw',
    category: 'Valuation',
    meaning:
      'Price ÷ Book Value per share. Book value is total assets minus total liabilities — what shareholders would theoretically receive if the company liquidated. A P/B above 1 means the market values the company above its accounting assets, typically because of brand, IP, or growth potential.',
    useWhen:
      "valuing asset-heavy businesses such as banks or insurers. Mostly meaningless for software and brands, so it isn't colour-rated.",
  },
  {
    key: 'earnings_yoy',
    label: 'Earnings YoY',
    type: 'pct',
    category: 'Growth',
    meaning:
      'Year-over-year change in earnings per share (EPS). Revenue growth is good, but earnings growth confirms the company is becoming more profitable — not just bigger. Strong earnings growth usually drives stock price appreciation over time.',
    useWhen:
      'checking that the company is getting more profitable, not just bigger. One-off items can make it swing a lot.',
  },
  {
    key: 'debt_to_equity',
    label: 'Debt / Equity',
    type: 'raw',
    category: 'Financial Health',
    meaning:
      "Total Debt ÷ Total Shareholders' Equity. Measures financial leverage. A high D/E ratio means the company is financed heavily by debt, which amplifies both gains and losses. Capital-intensive industries (utilities, telecom) naturally carry higher D/E ratios.",
    useWhen: 'comparing how much a company leans on debt against peers in its industry.',
  },
  {
    key: 'current_ratio',
    label: 'Current Ratio',
    type: 'raw',
    category: 'Financial Health',
    meaning:
      'Current Assets ÷ Current Liabilities. Measures short-term liquidity — can the company pay its bills due within 12 months? A ratio above 1.5 means comfortable short-term financial health. Below 1 can signal cash flow stress.',
    useWhen: 'checking whether the company can pay bills due in the next 12 months.',
  },
  {
    key: 'cash_runway',
    label: 'Cash Runway',
    type: 'runway',
    category: 'Financial Health',
    meaning:
      'Total Cash ÷ |Free Cash Flow burn|, in months or years. Only meaningful when FCF is negative — measures how long the company can keep operating at its current cash-burn rate before needing to raise more capital. Shown as "Self-funding" when FCF is already positive. This is the same runway calculation the Terminal Red Flag Sweep uses internally, surfaced here as its own tile.',
    useWhen:
      'a company is burning cash: it tells you how long it can last before it must raise money or borrow.',
  },
  {
    key: 'roe',
    label: 'Return on Equity',
    type: 'pct',
    category: 'Profitability',
    meaning:
      "Net Income ÷ Shareholders' Equity. Measures how efficiently management generates profit from shareholder capital. Warren Buffett uses ROE as a key indicator of durable competitive advantage. High ROE + low debt = exceptional business quality.",
    useWhen:
      'judging how well management turns shareholder money into profit. Heavy debt or buybacks can inflate it, so check Debt / Equity too.',
  },
  {
    key: 'roa',
    label: 'Return on Assets',
    type: 'pct',
    category: 'Profitability',
    meaning:
      'Net Income ÷ Total Assets. Measures how efficiently the company uses its assets to generate profit. Particularly useful for comparing companies within asset-heavy industries like manufacturing, airlines, or banks.',
    useWhen: 'comparing asset-heavy companies (banks, manufacturers, airlines) with each other.',
  },
  {
    key: 'short_ratio',
    label: 'Short Ratio',
    type: 'raw',
    category: 'Ownership & Sentiment',
    meaning:
      'Shares sold short ÷ average daily trading volume. Tells you how many days it would take all short sellers to cover their positions. High short interest can signal bearish institutional sentiment — but can also fuel a "short squeeze" if positive news arrives.',
    useWhen:
      'gauging how many investors are betting against the stock. Very high readings can also fuel sharp rallies (short squeezes).',
  },
  {
    key: 'insider_pct',
    label: 'Insider Ownership',
    type: 'pct',
    category: 'Ownership & Sentiment',
    meaning:
      "Percentage of shares owned by company executives, directors, and major insiders. High insider ownership aligns management incentives with shareholders. When insiders own a large stake, they are motivated to grow the company's long-term value.",
    useWhen: 'you want to know whether management has its own money in the stock.',
  },
  {
    key: 'institution_pct',
    label: 'Institutional Ownership',
    type: 'pct',
    category: 'Ownership & Sentiment',
    meaning:
      "Percentage of shares owned by hedge funds, mutual funds, pension funds, and other institutions. Very high institutional ownership means the stock is well-covered but also more vulnerable to coordinated selling. Very low means institutions haven't discovered it yet.",
    useWhen:
      "gauging how widely funds own the stock. It's context, not good or bad, so it isn't colour-rated.",
  },
]

export const TIMEFRAMES = ['1W', '1M', '6M', '1Y', 'ALL']

export const CHART_COLORS = [
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#dc2626',
  '#9333ea',
  '#0891b2',
  '#0d9488',
  '#db2777',
]
