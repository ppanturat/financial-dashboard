-- Row Level Security tests for the app tables.
-- Run with: supabase test db   (needs a local stack: supabase start)
--
-- Users: alice owns data, bob follows alice (accepted), carol has no relation.
-- Each block switches to the `authenticated` role with a JWT `sub`, the same
-- way PostgREST does for a signed-in browser, then checks what RLS allows.
begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

-- ---------------------------------------------------------------- helpers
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

-- ---------------------------------------------------------------- fixtures (as postgres, RLS bypassed)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'alice@test.local', '{"username":"alice","name":"Alice"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'bob@test.local',   '{"username":"bob","name":"Bob"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'carol@test.local', '{"username":"carol","name":"Carol"}');

insert into public.folders (id, user_id, name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Alice watchlist');
insert into public.portfolio_items (user_id, folder_id, ticker) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', 'NVDA');

insert into public.portfolio_folders (id, user_id, name, is_public) values
  (9001, '00000000-0000-0000-0000-0000000000a1', 'Alice public', true),
  (9002, '00000000-0000-0000-0000-0000000000a1', 'Alice private', false);
insert into public.portfolio_holdings (user_id, folder_id, ticker, amount, buy_price) values
  ('00000000-0000-0000-0000-0000000000a1', 9001, 'AAPL', 1, 100),
  ('00000000-0000-0000-0000-0000000000a1', 9002, 'MSFT', 1, 100);

insert into public.follow_requests (requester_user_id, target_user_id, status) values
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', 'accepted');

-- ---------------------------------------------------------------- signup trigger
select is((select count(*)::int from public.profiles where id in (
  '00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000c3')),
  3, 'handle_new_user creates a profile for each new auth user');

-- ---------------------------------------------------------------- anon
set local role anon;
select is_empty('select * from public.profiles', 'anon cannot read profiles');
select is_empty('select * from public.portfolio_folders', 'anon cannot read portfolios');
select pg_temp.logout();

-- ---------------------------------------------------------------- bob (accepted follower of alice)
select pg_temp.login('00000000-0000-0000-0000-0000000000b2');

select is((select count(*)::int from public.profiles), 3, 'signed-in users can read all profiles');
select is_empty('select * from public.folders', 'bob cannot see alice''s watchlist folders');
select is_empty('select * from public.portfolio_items', 'bob cannot see alice''s watchlist items');
select results_eq('select id from public.portfolio_folders order by id', array[9001::int8],
  'bob sees alice''s public portfolio but not her private one');
select results_eq('select ticker from public.portfolio_holdings order by ticker', array['AAPL'],
  'bob sees holdings in alice''s public portfolio only');

select throws_ok($$insert into public.folders (user_id, name) values ('00000000-0000-0000-0000-0000000000a1', 'x')$$,
  '42501', null, 'bob cannot create a watchlist folder for alice');
select throws_ok($$insert into public.portfolio_items (user_id, folder_id, ticker) values ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', 'TSLA')$$,
  '42501', null, 'bob cannot add to alice''s watchlist');
select throws_ok($$insert into public.portfolio_folders (user_id, name) values ('00000000-0000-0000-0000-0000000000a1', 'x')$$,
  '42501', null, 'bob cannot create a portfolio for alice');
select throws_ok($$insert into public.portfolio_holdings (user_id, folder_id, ticker, amount, buy_price) values ('00000000-0000-0000-0000-0000000000a1', 9001, 'TSLA', 1, 1)$$,
  '42501', null, 'bob cannot add holdings to alice''s portfolio');

-- writes to rows bob can only read (or not see) silently touch 0 rows; checked below as postgres
update public.profiles set name = 'hacked' where id = '00000000-0000-0000-0000-0000000000a1';
update public.portfolio_folders set name = 'hacked' where id = 9001;
update public.portfolio_holdings set amount = 999 where folder_id = 9001;
delete from public.portfolio_holdings where folder_id = 9001;
delete from public.folders where user_id = '00000000-0000-0000-0000-0000000000a1';
delete from public.profiles where id = '00000000-0000-0000-0000-0000000000a1';

select lives_ok($$insert into public.folders (user_id, name) values ('00000000-0000-0000-0000-0000000000b2', 'Bob list')$$,
  'bob can create his own watchlist folder');

select pg_temp.logout();
select is((select name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'Alice',
  'bob cannot update or delete alice''s profile');
select is((select name from public.portfolio_folders where id = 9001), 'Alice public',
  'bob cannot rename alice''s public portfolio');
select is((select sum(amount)::int from public.portfolio_holdings where folder_id = 9001), 1,
  'bob cannot change or delete alice''s holdings');
select is((select count(*)::int from public.folders where user_id = '00000000-0000-0000-0000-0000000000a1'), 1,
  'bob cannot delete alice''s watchlist folder');

-- ---------------------------------------------------------------- carol (no relation)
select pg_temp.login('00000000-0000-0000-0000-0000000000c3');

select is_empty('select * from public.portfolio_folders', 'carol (not a follower) sees no portfolios');
select is_empty('select * from public.portfolio_holdings', 'carol (not a follower) sees no holdings');
select is_empty('select * from public.follow_requests', 'carol cannot see follow requests between others');
select throws_ok($$insert into public.follow_requests (requester_user_id, target_user_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2')$$,
  '42501', null, 'carol cannot create a follow request between two other users');
select lives_ok($$insert into public.follow_requests (requester_user_id, target_user_id) values ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000a1')$$,
  'carol can send alice a follow request');

-- global_metrics: shared ticker list, insert-only for clients
select lives_ok($$insert into public.global_metrics (ticker) values ('ZZZZ')$$, 'clients can add a ticker to global_metrics');
update public.global_metrics set ticker = 'YYYY' where ticker = 'ZZZZ';
delete from public.global_metrics where ticker = 'ZZZZ';
select pg_temp.logout();
select is((select count(*)::int from public.global_metrics where ticker = 'ZZZZ'), 1,
  'clients cannot update or delete global_metrics rows');

-- ---------------------------------------------------------------- known gaps (todo: fixed in a later migration)
select pg_temp.login('00000000-0000-0000-0000-0000000000c3');
select todo('requester can currently self-accept a follow request', 2);
update public.follow_requests set status = 'accepted' where requester_user_id = '00000000-0000-0000-0000-0000000000c3';
select is_empty('select * from public.portfolio_holdings',
  'a requester cannot accept their own follow request');
select throws_ok($$insert into public.follow_requests (requester_user_id, target_user_id, status) values ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b2', 'accepted')$$,
  '42501', null, 'a new follow request cannot start as accepted');
select pg_temp.logout();

select * from finish();
rollback;
