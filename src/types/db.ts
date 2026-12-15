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
