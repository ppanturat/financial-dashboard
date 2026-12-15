/**
 * db.ts — row shapes for the Supabase tables the frontend reads, matching
 * supabase/migrations/. Timestamps arrive as ISO strings.
 */

export interface Profile {
  id: string
  username: string | null
  name: string | null
  display_name?: string | null
  avatar_url: string | null
  portfolio_public?: boolean
  created_at?: string | null
}

/** a watchlist folder as the app holds it: the folder plus its tickers */
export interface WatchlistFolder {
  id: string
  name: string
  tickers: string[]
}

export interface PortfolioFolder {
  id: number
  user_id: string
  name: string
  is_public: boolean | null
  created_at: string | null
  /** profit locked in by sales (migration 20261216000000); absent before it runs */
  realized_pnl?: number | null
}

export interface Holding {
  id: number
  user_id: string
  folder_id: number | null
  ticker: string
  amount: number
  buy_price: number
  created_at: string | null
}

export interface FollowRequest {
  id: number
  requester_user_id: string | null
  target_user_id: string | null
  status: 'pending' | 'accepted' | 'rejected' | string | null
  created_at: string | null
}

export type NotificationType =
  'follow_request' | 'follow_accepted' | 'friend_trade' | 'price_alert' | 'earnings'

/** a row of public.notifications, with the actor's profile embedded */
export interface AppNotification {
  id: number
  user_id: string
  actor_id: string | null
  type: NotificationType
  data: {
    request_id?: number
    ticker?: string
    action?: 'buy' | 'sell'
    shares?: number
    price?: number
    portfolio_id?: number
    portfolio_name?: string
    alert_id?: number
    direction?: 'above' | 'below'
    target_price?: number
    /** earnings date, YYYY-MM-DD */
    date?: string
  }
  read_at: string | null
  created_at: string
  actor?: Pick<Profile, 'id' | 'username' | 'name' | 'avatar_url'> | null
}

export interface PriceAlert {
  id: number
  user_id: string
  ticker: string
  direction: 'above' | 'below'
  target_price: number
  triggered_at: string | null
  triggered_price: number | null
  created_at: string
}
