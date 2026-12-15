-- Notification settings (mute types) and earnings reminders.
--
-- 1. public.notification_settings: one row per user listing the notification
--    types they muted. A before-insert trigger on public.notifications drops
--    muted types, so every source (triggers, the earnings function) respects it.
-- 2. 'earnings' notifications: the app looks up the next earnings date of the
--    stocks in your watchlists and portfolios (GET /api/earnings) and calls
--    public.notify_earnings(ticker, date) for those reporting within 7 days.
--    The function checks the stock is really yours, and each (ticker, date)
--    reminds you once, even if you clear the notification.

-- ---------------------------------------------------------------- earnings type
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
    check (type in ('follow_request', 'follow_accepted', 'friend_trade', 'price_alert', 'earnings'));

-- ---------------------------------------------------------------- settings
create table public.notification_settings (
    user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
    muted_types text[] not null default '{}'
        check (muted_types <@ array['follow_request', 'follow_accepted', 'friend_trade',
                                    'price_alert', 'earnings']::text[]),
    updated_at timestamptz not null default now()
);

alter table public.notification_settings enable row level security;

create policy "Users have full control over own notification settings"
    on public.notification_settings for all to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

revoke all on public.notification_settings from anon, authenticated;
grant select, insert, delete on public.notification_settings to authenticated;
-- user_id is listed because upserts (insert ... on conflict do update) set every column sent;
-- the policy still pins it to the caller.
grant update (user_id, muted_types, updated_at) on public.notification_settings to authenticated;
grant select, insert, update, delete on public.notification_settings to service_role;

create or replace function public.skip_muted_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (select 1 from public.notification_settings s
                where s.user_id = new.user_id and new.type = any (s.muted_types)) then
        return null;
    end if;
    return new;
end;
$$;

create trigger skip_muted_notification
    before insert on public.notifications
    for each row execute function public.skip_muted_notification();

-- ---------------------------------------------------------------- earnings reminders
-- Which reminders were already made, so clearing the bell doesn't bring them
-- back. No policies: only notify_earnings() touches it.
create table public.earnings_reminders_sent (
    user_id uuid not null references public.profiles(id) on delete cascade,
    ticker text not null,
    earnings_date date not null,
    created_at timestamptz not null default now(),
    primary key (user_id, ticker, earnings_date)
);

alter table public.earnings_reminders_sent enable row level security;
revoke all on public.earnings_reminders_sent from anon, authenticated;
grant select, insert, update, delete on public.earnings_reminders_sent to service_role;

-- Returns true when a reminder was made (or would have been, if muted).
create or replace function public.notify_earnings(p_ticker text, p_date date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    t text := upper(trim(p_ticker));
begin
    if uid is null then
        raise exception 'Not signed in.' using errcode = '42501';
    end if;
    if t !~ '^[A-Z0-9.^=-]{1,15}$' then
        raise exception 'Invalid ticker.' using errcode = '22023';
    end if;
    -- only for reports coming up in the next week
    if p_date is null or p_date < current_date or p_date > current_date + 7 then
        return false;
    end if;
    -- only for stocks the caller watches or holds
    if not exists (select 1 from public.portfolio_items
                    where user_id = uid and upper(ticker) = t)
       and not exists (select 1 from public.portfolio_holdings
                        where user_id = uid and upper(ticker) = t and amount > 0) then
        return false;
    end if;

    insert into public.earnings_reminders_sent (user_id, ticker, earnings_date)
    values (uid, t, p_date)
    on conflict do nothing;
    if not found then
        return false;
    end if;

    insert into public.notifications (user_id, type, data)
    values (uid, 'earnings', jsonb_build_object('ticker', t, 'date', p_date));
    return true;
end;
$$;

revoke execute on function public.notify_earnings(text, date) from public, anon;
grant execute on function public.notify_earnings(text, date) to authenticated, service_role;
revoke execute on function public.skip_muted_notification() from public, anon, authenticated;
