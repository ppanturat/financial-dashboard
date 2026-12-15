-- Realized P/L per portfolio.
--
-- Holdings keep only shares and average cost, so the profit from a sale used
-- to disappear once the shares were gone. Each sale now adds
-- (sale price - average cost) x shares sold to its portfolio's total.
-- Kept on the portfolio rather than the holding so it survives deleting a
-- fully sold holding.

alter table public.portfolio_folders
    add column if not exists realized_pnl numeric not null default 0;

-- Atomic increment. security invoker: the caller's RLS applies, and the
-- user_id check makes a call on someone else's portfolio a no-op (returns null).
create or replace function public.record_realized_pnl(p_folder_id bigint, p_amount numeric)
returns numeric
language sql
security invoker
set search_path = ''
as $$
    update public.portfolio_folders
       set realized_pnl = realized_pnl + p_amount
     where id = p_folder_id
       and user_id = auth.uid()
    returning realized_pnl;
$$;

revoke execute on function public.record_realized_pnl(bigint, numeric) from public, anon;
grant execute on function public.record_realized_pnl(bigint, numeric) to authenticated;
