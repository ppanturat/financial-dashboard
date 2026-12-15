-- Notifications (the bell) and price alerts.
--
-- public.notifications holds one row per thing to tell a user about. Clients
-- can't insert into it: rows are only made by the triggers below, which run as
-- the table owner (security definer), so nobody can send someone a fake
-- notification. A user can read, mark read and delete their own rows only.
--
-- Types:
--   follow_request   someone asked to follow you         (actor = requester)
--   follow_accepted  someone accepted your follow request (actor = target)
--   friend_trade     someone you follow bought or sold in a public portfolio
--   price_alert      one of your price alerts was hit     (actor = null)
--
-- public.price_alerts holds "tell me when TICKER goes above/below PRICE". The
-- app checks open alerts against live prices and marks them triggered; marking
-- one triggered creates its notification.

-- ---------------------------------------------------------------- tables
create table public.notifications (
    id bigint generated always as identity primary key,
    user_id uuid not null references public.profiles(id) on delete cascade,
    actor_id uuid references public.profiles(id) on delete cascade,
    type text not null
        check (type in ('follow_request', 'follow_accepted', 'friend_trade', 'price_alert')),
    data jsonb not null default '{}'::jsonb,
    read_at timestamptz,
    created_at timestamptz not null default now()
);

create index idx_notifications_user_created
    on public.notifications (user_id, created_at desc);
create index idx_notifications_follow_request
    on public.notifications (((data ->> 'request_id')::bigint))
    where type = 'follow_request';

create table public.price_alerts (
    id bigint generated always as identity primary key,
    user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
    ticker text not null check (ticker ~ '^[A-Z0-9.^=-]{1,15}$'),
    direction text not null check (direction in ('above', 'below')),
    target_price numeric not null check (target_price > 0),
    triggered_at timestamptz,
    triggered_price numeric check (triggered_price > 0),
    created_at timestamptz not null default now()
);

create index idx_price_alerts_user on public.price_alerts (user_id);

-- ---------------------------------------------------------------- RLS
alter table public.notifications enable row level security;
alter table public.price_alerts enable row level security;

create policy "Users can read their own notifications"
    on public.notifications for select to authenticated
    using (auth.uid() = user_id);

create policy "Users can mark their own notifications read"
    on public.notifications for update to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users can delete their own notifications"
    on public.notifications for delete to authenticated
    using (auth.uid() = user_id);

create policy "Users have full control over own price alerts"
    on public.price_alerts for all to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

-- Explicit grants: production doesn't always have Supabase's default grants.
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

revoke all on public.price_alerts from anon, authenticated;
grant select, insert, delete on public.price_alerts to authenticated;
grant update (direction, target_price, triggered_at, triggered_price)
    on public.price_alerts to authenticated;

grant select, insert, update, delete on public.notifications, public.price_alerts to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------------------------------------------------------------- follow requests
create or replace function public.notify_follow_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if tg_op = 'INSERT' then
        if new.status = 'pending' then
            insert into public.notifications (user_id, actor_id, type, data)
            values (new.target_user_id, new.requester_user_id, 'follow_request',
                    jsonb_build_object('request_id', new.id));
        end if;
    elsif tg_op = 'UPDATE' then
        if old.status = 'pending' and new.status is distinct from 'pending' then
            -- the request is answered: its notification no longer needs attention
            update public.notifications
               set read_at = coalesce(read_at, now())
             where type = 'follow_request'
               and (data ->> 'request_id')::bigint = new.id;
            if new.status = 'accepted' then
                insert into public.notifications (user_id, actor_id, type, data)
                values (new.requester_user_id, new.target_user_id, 'follow_accepted',
                        jsonb_build_object('request_id', new.id));
            end if;
        end if;
    elsif tg_op = 'DELETE' then
        -- a cancelled request shouldn't stay in the target's bell
        delete from public.notifications
         where type = 'follow_request'
           and (data ->> 'request_id')::bigint = old.id
           and read_at is null;
        return old;
    end if;
    return new;
end;
$$;

create trigger notify_follow_request
    after insert or update of status or delete on public.follow_requests
    for each row execute function public.notify_follow_request();

-- ---------------------------------------------------------------- friends' trades
-- A buy (new holding, or more shares) or sell (fewer shares) in a public
-- portfolio notifies everyone who follows the owner. Holdings with 0 shares
-- (e.g. a watchlist imported as a portfolio) are not trades.
create or replace function public.notify_friend_trade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    delta numeric;
    folder record;
begin
    if tg_op = 'INSERT' then
        delta := new.amount;
    else
        delta := new.amount - old.amount;
    end if;
    if delta is null or delta = 0 then
        return new;
    end if;

    select id, name, is_public into folder
      from public.portfolio_folders where id = new.folder_id;
    if folder.id is null or folder.is_public is not true then
        return new;
    end if;

    insert into public.notifications (user_id, actor_id, type, data)
    select fr.requester_user_id, new.user_id, 'friend_trade',
           jsonb_build_object(
               'ticker', new.ticker,
               'action', case when delta > 0 then 'buy' else 'sell' end,
               'shares', abs(delta),
               'price', new.buy_price,
               'portfolio_id', folder.id,
               'portfolio_name', folder.name)
      from public.follow_requests fr
     where fr.target_user_id = new.user_id
       and fr.status = 'accepted'
       and fr.requester_user_id is not null;
    return new;
end;
$$;

create trigger notify_friend_trade
    after insert or update of amount on public.portfolio_holdings
    for each row execute function public.notify_friend_trade();

-- ---------------------------------------------------------------- price alerts
create or replace function public.notify_price_alert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if old.triggered_at is null and new.triggered_at is not null then
        insert into public.notifications (user_id, type, data)
        values (new.user_id, 'price_alert',
                jsonb_build_object(
                    'alert_id', new.id,
                    'ticker', new.ticker,
                    'direction', new.direction,
                    'target_price', new.target_price,
                    'price', new.triggered_price));
    end if;
    return new;
end;
$$;

create trigger notify_price_alert
    after update of triggered_at on public.price_alerts
    for each row execute function public.notify_price_alert();

-- Keep the alert list small: at most 50 open alerts per user.
create or replace function public.limit_price_alerts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if (select count(*) from public.price_alerts
         where user_id = new.user_id and triggered_at is null) >= 50 then
        raise exception 'You can have at most 50 open price alerts.' using errcode = '54000';
    end if;
    return new;
end;
$$;

create trigger limit_price_alerts
    before insert on public.price_alerts
    for each row execute function public.limit_price_alerts();

-- Trigger functions are only called by their triggers.
revoke execute on function public.notify_follow_request() from public, anon, authenticated;
revoke execute on function public.notify_friend_trade() from public, anon, authenticated;
revoke execute on function public.notify_price_alert() from public, anon, authenticated;
revoke execute on function public.limit_price_alerts() from public, anon, authenticated;
