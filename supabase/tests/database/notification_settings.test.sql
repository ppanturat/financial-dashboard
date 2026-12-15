-- Notification settings (muting) and earnings reminders.
-- Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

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

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'alice@test.local', '{"username":"alice","name":"Alice"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'bob@test.local',   '{"username":"bob","name":"Bob"}');

insert into public.folders (id, user_id, name) values
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-0000000000a1', 'Alice list');
insert into public.portfolio_items (user_id, folder_id, ticker) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000011', 'NVDA');
insert into public.portfolio_folders (id, user_id, name, is_public) values
  (9201, '00000000-0000-0000-0000-0000000000a1', 'Alice', true);
insert into public.portfolio_holdings (user_id, folder_id, ticker, amount, buy_price) values
  ('00000000-0000-0000-0000-0000000000a1', 9201, 'KO', 3, 60),
  ('00000000-0000-0000-0000-0000000000a1', 9201, 'PEP', 0, 0);
insert into public.follow_requests (requester_user_id, target_user_id, status) values
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', 'accepted');

-- ---------------------------------------------------------------- earnings
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select ok(public.notify_earnings('nvda', current_date + 3), 'reminder for a watchlist stock');
select ok(public.notify_earnings('KO', current_date), 'reminder for a held stock, reporting today');
select ok(not public.notify_earnings('NVDA', current_date + 3), 'the same report only reminds once');
select ok(not public.notify_earnings('PEP', current_date + 2), 'no reminder for a 0-share holding');
select ok(not public.notify_earnings('TSLA', current_date + 2), 'no reminder for a stock you don''t follow');
select ok(not public.notify_earnings('KO', current_date + 30), 'no reminder more than a week ahead');
select ok(not public.notify_earnings('KO', current_date - 1), 'no reminder for a past report');
select throws_ok($$select public.notify_earnings('bad ticker!', current_date)$$, '22023', null,
  'tickers are validated');
select results_eq($$select data ->> 'ticker' from public.notifications where type = 'earnings' order by id$$,
  array['NVDA', 'KO'], 'alice has two earnings reminders');

delete from public.notifications where type = 'earnings';
select ok(not public.notify_earnings('NVDA', current_date + 3),
  'clearing the bell doesn''t bring a reminder back');
select throws_ok('select * from public.earnings_reminders_sent', '42501', null,
  'clients cannot read the reminder log');
select pg_temp.logout();

set local role anon;
select throws_ok($$select public.notify_earnings('NVDA', current_date)$$, '42501', null,
  'anon cannot call notify_earnings');
select pg_temp.logout();

-- ---------------------------------------------------------------- muting
select pg_temp.login('00000000-0000-0000-0000-0000000000b2');
select lives_ok($$insert into public.notification_settings (muted_types) values ('{friend_trade}')$$,
  'bob can mute friends'' trades');
select lives_ok($$insert into public.notification_settings (user_id, muted_types) values ('00000000-0000-0000-0000-0000000000b2', '{friend_trade}') on conflict (user_id) do update set user_id = excluded.user_id, muted_types = excluded.muted_types$$,
  'bob can upsert his settings (what the app sends)');
select throws_ok($$update public.notification_settings set user_id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'bob cannot hand his settings row to alice');
select throws_ok($$update public.notification_settings set muted_types = '{nonsense}'$$,
  '23514', null, 'only known types can be muted');
select throws_ok($$insert into public.notification_settings (user_id, muted_types) values ('00000000-0000-0000-0000-0000000000a1', '{earnings}')$$,
  '42501', null, 'bob cannot change alice''s settings');
select pg_temp.logout();

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.portfolio_holdings (user_id, folder_id, ticker, amount, buy_price) values
  ('00000000-0000-0000-0000-0000000000a1', 9201, 'MSFT', 2, 400);
select is_empty('select * from public.notification_settings', 'alice cannot see bob''s settings');
select pg_temp.logout();

select is((select count(*)::int from public.notifications
            where user_id = '00000000-0000-0000-0000-0000000000b2' and type = 'friend_trade'), 0,
  'muted friend trades are not created');

update public.notification_settings set muted_types = '{}'
 where user_id = '00000000-0000-0000-0000-0000000000b2';
update public.portfolio_holdings set amount = 5 where ticker = 'MSFT';
select is((select count(*)::int from public.notifications
            where user_id = '00000000-0000-0000-0000-0000000000b2' and type = 'friend_trade'), 1,
  'unmuting brings them back');

select * from finish();
rollback;
