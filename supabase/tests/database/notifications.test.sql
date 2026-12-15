-- Notifications (the bell) and price alerts: triggers and RLS.
-- Run with: supabase test db
--
-- alice owns portfolios, bob already follows alice (accepted), carol and dave
-- start with no relation.
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'alice@test.local', '{"username":"alice","name":"Alice"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'bob@test.local',   '{"username":"bob","name":"Bob"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'carol@test.local', '{"username":"carol","name":"Carol"}'),
  ('00000000-0000-0000-0000-0000000000d4', 'dave@test.local',  '{"username":"dave","name":"Dave"}');

insert into public.portfolio_folders (id, user_id, name, is_public) values
  (9101, '00000000-0000-0000-0000-0000000000a1', 'Alice public', true),
  (9102, '00000000-0000-0000-0000-0000000000a1', 'Alice private', false);

insert into public.follow_requests (requester_user_id, target_user_id, status) values
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', 'accepted');

select is((select count(*)::int from public.notifications), 0,
  'a follow inserted as accepted (e.g. by the seed script) makes no notification');

-- ---------------------------------------------------------------- follow request -> target
select pg_temp.login('00000000-0000-0000-0000-0000000000c3');
insert into public.follow_requests (requester_user_id, target_user_id) values
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000a1');
select is_empty('select * from public.notifications',
  'the requester gets no notification for their own request');
select pg_temp.logout();

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select results_eq($$select type, actor_id, read_at is null from public.notifications$$,
  $$values ('follow_request'::text, '00000000-0000-0000-0000-0000000000c3'::uuid, true)$$,
  'alice gets an unread follow_request from carol');
select ok((select (data ->> 'request_id')::bigint = (select id from public.follow_requests
            where requester_user_id = '00000000-0000-0000-0000-0000000000c3')
           from public.notifications where type = 'follow_request'),
  'the notification carries the request id');

-- alice accepts
update public.follow_requests set status = 'accepted'
 where requester_user_id = '00000000-0000-0000-0000-0000000000c3';
select isnt((select read_at from public.notifications where type = 'follow_request'), null,
  'answering a request marks its notification read');
select pg_temp.logout();

select pg_temp.login('00000000-0000-0000-0000-0000000000c3');
select results_eq($$select type, actor_id from public.notifications$$,
  $$values ('follow_accepted'::text, '00000000-0000-0000-0000-0000000000a1'::uuid)$$,
  'carol is told alice accepted');
select pg_temp.logout();

-- rejected requests tell the requester nothing
select pg_temp.login('00000000-0000-0000-0000-0000000000d4');
insert into public.follow_requests (requester_user_id, target_user_id) values
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.logout();
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
update public.follow_requests set status = 'rejected'
 where requester_user_id = '00000000-0000-0000-0000-0000000000d4';
select pg_temp.logout();
select pg_temp.login('00000000-0000-0000-0000-0000000000d4');
select is_empty('select * from public.notifications', 'a rejected requester is not notified');

-- a cancelled request disappears from the target's bell
insert into public.follow_requests (requester_user_id, target_user_id) values
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.logout();
select is((select count(*)::int from public.notifications
            where user_id = '00000000-0000-0000-0000-0000000000b2' and type = 'follow_request'), 1,
  'bob has dave''s request');
select pg_temp.login('00000000-0000-0000-0000-0000000000d4');
delete from public.follow_requests where target_user_id = '00000000-0000-0000-0000-0000000000b2';
select pg_temp.logout();
select is((select count(*)::int from public.notifications
            where user_id = '00000000-0000-0000-0000-0000000000b2' and type = 'follow_request'), 0,
  'cancelling the request removes it from bob''s bell');

-- ---------------------------------------------------------------- friends' trades
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.portfolio_holdings (user_id, folder_id, ticker, amount, buy_price) values
  ('00000000-0000-0000-0000-0000000000a1', 9101, 'NVDA', 5, 120);
insert into public.portfolio_holdings (user_id, folder_id, ticker, amount, buy_price) values
  ('00000000-0000-0000-0000-0000000000a1', 9102, 'TSLA', 3, 200);
insert into public.portfolio_holdings (user_id, folder_id, ticker, amount, buy_price) values
  ('00000000-0000-0000-0000-0000000000a1', 9101, 'AMD', 0, 0);
update public.portfolio_holdings set amount = 2 where ticker = 'NVDA';
update public.portfolio_holdings set buy_price = 130 where ticker = 'NVDA';
select is_empty($$select * from public.notifications where type = 'friend_trade'$$,
  'alice is not notified of her own trades');
select pg_temp.logout();

select pg_temp.login('00000000-0000-0000-0000-0000000000b2');
select results_eq(
  $$select data ->> 'ticker', data ->> 'action', (data ->> 'shares')::numeric
      from public.notifications where type = 'friend_trade' order by id$$,
  $$values ('NVDA', 'buy', 5::numeric), ('NVDA', 'sell', 3::numeric)$$,
  'bob (follower) sees alice''s buy and sell in her public portfolio only');
select pg_temp.logout();

select is((select count(*)::int from public.notifications where type = 'friend_trade'
            and user_id = '00000000-0000-0000-0000-0000000000c3'), 2,
  'carol (accepted since) gets the same two trades');
select is((select count(*)::int from public.notifications where type = 'friend_trade'
            and user_id = '00000000-0000-0000-0000-0000000000d4'), 0,
  'dave (rejected) gets no trades');
select is((select count(*)::int from public.notifications
            where data ->> 'ticker' in ('TSLA', 'AMD')), 0,
  'private-portfolio trades and 0-share rows notify nobody');

-- ---------------------------------------------------------------- notification RLS
select pg_temp.login('00000000-0000-0000-0000-0000000000b2');
select is((select count(*)::int from public.notifications), 2, 'bob sees only his own notifications');
select throws_ok($$insert into public.notifications (user_id, type) values ('00000000-0000-0000-0000-0000000000a1', 'price_alert')$$,
  '42501', null, 'clients cannot create notifications for others');
select throws_ok($$insert into public.notifications (user_id, type) values ('00000000-0000-0000-0000-0000000000b2', 'price_alert')$$,
  '42501', null, 'clients cannot create notifications for themselves');
select throws_ok($$update public.notifications set data = '{"ticker":"FAKE"}'$$,
  '42501', null, 'clients cannot rewrite a notification''s content');
select lives_ok($$update public.notifications set read_at = now()$$, 'bob can mark his notifications read');
-- these touch 0 rows because of RLS; checked below as postgres
update public.notifications set read_at = now() where user_id = '00000000-0000-0000-0000-0000000000c3';
delete from public.notifications where user_id = '00000000-0000-0000-0000-0000000000c3';
select pg_temp.logout();
select is((select count(*)::int from public.notifications
            where user_id = '00000000-0000-0000-0000-0000000000c3' and read_at is null), 3,
  'bob cannot mark or delete carol''s notifications');

select pg_temp.login('00000000-0000-0000-0000-0000000000c3');
delete from public.notifications where type = 'friend_trade';
select is((select count(*)::int from public.notifications), 1, 'carol can delete her own notifications');
select pg_temp.logout();

set local role anon;
select throws_ok('select * from public.notifications', '42501', null, 'anon cannot read notifications');
select pg_temp.logout();

-- ---------------------------------------------------------------- price alerts
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select lives_ok($$insert into public.price_alerts (ticker, direction, target_price) values ('NVDA', 'above', 150)$$,
  'alice can create a price alert (user_id defaults to her)');
select throws_ok($$insert into public.price_alerts (user_id, ticker, direction, target_price) values ('00000000-0000-0000-0000-0000000000b2', 'NVDA', 'above', 150)$$,
  '42501', null, 'alice cannot create an alert for bob');
select throws_ok($$insert into public.price_alerts (ticker, direction, target_price) values ('nvda; drop', 'above', 1)$$,
  '23514', null, 'tickers are validated');
select throws_ok($$update public.price_alerts set user_id = '00000000-0000-0000-0000-0000000000b2'$$,
  '42501', null, 'an alert cannot be moved to another user');
update public.price_alerts set triggered_at = now(), triggered_price = 151.5;
select results_eq(
  $$select data ->> 'ticker', data ->> 'direction', (data ->> 'price')::numeric
      from public.notifications where type = 'price_alert'$$,
  $$values ('NVDA', 'above', 151.5::numeric)$$,
  'marking an alert triggered puts it in alice''s bell');
update public.price_alerts set triggered_at = now();
select is((select count(*)::int from public.notifications where type = 'price_alert'), 1,
  'an alert only notifies once');
select pg_temp.logout();

select pg_temp.login('00000000-0000-0000-0000-0000000000b2');
select is_empty('select * from public.price_alerts', 'bob cannot see alice''s alerts');
update public.price_alerts set target_price = 1;
delete from public.price_alerts;
select pg_temp.logout();
select is((select target_price from public.price_alerts), 150::numeric,
  'bob cannot change or delete alice''s alerts');

select * from finish();
rollback;
