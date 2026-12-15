# Features

What each screen does and how it works underneath. File names are relative to `src/features/`. The formulas behind every score are in [Scoring and Quant Models](./11-scoring-and-quant-models.md).

## Accounts

- **Try the demo:** a button on the sign-in page logs in as a shared demo user with sample watchlists, portfolios and people to follow. It needs no sign-up, and the data resets every night. It only shows when `VITE_DEMO_EMAIL` and `VITE_DEMO_PASSWORD` are set.
- **Sign-up is invite-only:** register with a name, username, email, password and an invite code from the owner, then confirm the email. A Supabase auth hook checks the code server-side (see [Development → Invite codes](./08-development.md#invite-codes)). Usernames are checked for availability as you type.
- **Password reset** (`auth/AuthPage.jsx`, `auth/SetNewPasswordPage.jsx`, `auth/useAuth.js`):
  1. **Forgot password?** sends a reset email through Supabase. **Resend** unlocks after 60 seconds.
  2. The emailed link opens a *recovery session*. `useAuth` catches the `PASSWORD_RECOVERY` event, and `App.tsx` shows the set-new-password screen instead of the dashboard. Without that check, a recovery session looks like a normal sign-in and the user could never set a new password.

## Market (`/stock/:ticker`)

`market/MarketPage.tsx`, with watchlists from `market/useFolders.ts` and data from `market/useStockData.ts`.

- **Watchlists:**
  - Folders of tickers, managed from the sidebar (create, rename, delete).
  - The active folder's tickers show as chips in the header.
  - The ticker search adds a symbol to the active folder and opens it.
- **Price row and chart:** price, day change, sector tags, a **Price alert** button, and a 1W / 1M / 6M / 1Y / ALL chart.
- **Key Metrics** (`market/MetricsGrid.tsx`):
  - 18 metrics defined in `lib/constants.js`, grouped into Financial Health, Profitability, Valuation, Growth, and Ownership & Sentiment.
  - The **Key** pill shows the 5 headline metrics.
  - Each tile has an **i** button that explains the metric and its scale.
- **Score cards:**
  - The Metrics Summary (0–100 score and verdict) and the Quantitative Assessment read the same `generateMetricsSummary()`, so they can't disagree.
  - The Quantitative Assessment adds a narrative sweep and Bull/Bear text on top.
- **Technical Trigger** (`market/TechnicalSignalCard.tsx`): RSI recovery above 30, price above the 50-day average, and a volume spike. Each condition has its own explanation.
- **Adoption Reality Check and Terminal Red Flag** (`market/AdoptionRedFlagCards.tsx`) show only when their rule applies.
- **Quant Models** (`market/QuantModelsCards.tsx`):
  - Altman Z, Piotroski F (with all 9 tests listed) and Beneish M.
  - They stay separate from the 0–100 score, because they're categorical models with fixed academic coefficients.
  - A card is hidden when Yahoo lacks a line item it needs.
- **ETFs:** the metrics and quant cards are replaced by the fund's top holdings and an ETF profile.
- **News and profile:** ticker news (`market/StockNewsFeed.tsx`) and a collapsible company description.

## Portfolio (`/portfolio`)

`portfolio/PortfolioPage.tsx` and `portfolio/usePortfolio.ts`.

- **Multiple portfolios:**
  - Each is a folder in the sidebar.
  - A watchlist can be imported as a new portfolio; its tickers start at zero shares.
- **Holdings:**
  - **+ Add Holding** opens `portfolio/HoldingModal.tsx`: ticker search, shares and average cost.
  - Each holding is a row you tap to expand: shares, average cost, live price, P&L %, plus **Trade**, **Edit** and **Remove**.
  - **Trade** (`portfolio/TradeModal.tsx`) has a buy/sell toggle. Buying recalculates the weighted average cost; selling keeps it and adds (sale price − average cost) × shares to the portfolio's realized P/L.
- **Totals and charts:**
  - Total balance, open P&L and realized P/L from sales.
  - An allocation donut.
  - A growth chart (1D–1Y): today's holdings priced at each past close from `/api/history` (`portfolio/portfolioHistory.ts`). The app stores positions, not dated trades, so it shows how the current holdings performed rather than the account's exact history.
  - A dividend income chart from `/api/dividends`, by month or by stock.
- **Currency:** a USD/THB toggle with a live exchange rate.
- **Privacy:** each portfolio is public or private, set from the Network tab. Only public portfolios appear to followers.

## Network (`/network`, `/u/:username`)

`network/NetworkPage.tsx` and `network/useSocial.ts`.

- **Profile card:**
  - Avatar, name, username, **Edit Profile**, and four stats: Following, Followers, Portfolios, Public.
  - Tapping a stat opens that list. The Portfolios list also holds the public/private toggles.
- **Finding people:** the header search (`network/InvestorSearchBar.tsx`) filters the already-loaded profiles and sends follow requests. Incoming requests are accepted or declined at the top of the page.
- **Feed** (`network/NetworkFeed.tsx`):
  - Buys, sells and new portfolios from people you follow.
  - Each item shows the trade price and the live price with live P&L.
  - Filters: All, Buys, Sells.
- **Friend portfolios:** opening someone you follow shows their public portfolio at `/u/:username` (`network/UserPortfolioPage.tsx`), with the same charts as your own. The link can be shared and survives a reload.

## News (`/news`)

- `news/NewsPage.tsx` ranks market news from `/api/market-news` into three groups:
  - trusted wire services,
  - analyst and opinion outlets,
  - everything else.
- The backend strips the HTML that Yahoo embeds in titles and summaries.
- **Fear & Greed** (`news/FearGreedBanner.tsx`): a two-factor gauge on VOO. The backend computes the single label, and the widget shows it everywhere.

## Notifications

```mermaid
flowchart LR
    FR[Follow request<br/>sent or accepted] --> T{{Database triggers}}
    TR[Holding added or changed<br/>in a public portfolio] --> T
    PA["Price alert hit<br/>(app checks every 5 min)"] -->|"set triggered_at"| T
    ER["Earnings within 7 days<br/>(app checks every 6 h)"] -->|"notify_earnings()"| T
    T --> M{Type muted in<br/>notification_settings?}
    M -->|yes| X[dropped]
    M -->|no| N[(notifications)]
    N -->|polled every minute| B[Bell + panel]
```

The bell in the header (`notifications/NotificationBell.tsx`) shows:

- follow requests and acceptances,
- trades by people you follow, in their public portfolios,
- triggered price alerts,
- upcoming earnings for tickers you watch or hold.

Database triggers create notifications, so a browser can't fake one. The settings panel mutes types, and muted types are never created. See [Database Schema](./03-database-schema.md#notifications).

- **Price alerts** (`notifications/PriceAlerts.tsx`): "tell me when TICKER goes above/below PRICE". Open alerts are checked against live prices every 5 minutes while the app is open, and each fires once.
- **Earnings reminders** (`notifications/useEarningsReminders.ts`): every 6 hours while the app is open, upcoming earnings dates from `/api/earnings` create a reminder when a report is within 7 days. Each report reminds only once.

## Layout and navigation

- **Wide screens:** a sidebar with the four tabs and the folder list. It collapses to icons, and the choice is remembered.
- **Below 1024 px:** a bottom tab bar, with the folder list in a drawer opened from the header.
- **Dark mode:** the header toggle switches between light and dark. Until it's used, the app follows the system setting.
- **Navigation:** the tab, ticker and viewed profile are in the URL, so browser back/forward and shared links work. See [Architecture → URLs](./01-architecture.md#urls).
