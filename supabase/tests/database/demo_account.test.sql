-- Demo account and seed-user isolation (migration *_demo_account.sql).
-- demo  = shared demo login   (app_metadata: seed + demo)
-- maya  = seeded sample user  (app_metadata: seed)
-- alice = a real user, with a real friend bob who follows her
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

create function pg_temp.login(uid uuid, app_meta jsonb default '{}') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'app_metadata', app_meta)::text, true);
end $$;

create function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

insert into auth.users (id, email, encrypted_password, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'demo@test.local',  'hash-demo',  '{"seed":true,"demo":true}', '{"username":"demo","name":"Demo"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'maya@test.local',  'hash-maya',  '{"seed":true}',             '{"username":"maya","name":"Maya"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'alice@test.local', 'hash-alice', '{}',                        '{"username":"alice","name":"Alice"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'bob@test.local',   'hash-bob',   '{}',                        '{"username":"bob","name":"Bob"}');

insert into public.portfolio_folders (id, user_id, name, is_public) values
  (8001, '00000000-0000-0000-0000-0000000000a1', 'Alice public', true);
insert into public.portfolio_holdings (user_id, folder_id, ticker, amount, buy_price) values
  ('00000000-0000-0000-0000-0000000000a1', 8001, 'AAPL', 1, 100);
insert into public.follow_requests (id, requester_user_id, target_user_id, status) values
  (7001, '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', 'pending');

-- ---------------------------------------------------------------- demo user
select pg_temp.login('00000000-0000-0000-0000-0000000000d1', '{"seed":true,"demo":true}');

select results_eq('select username from public.profiles order by username', array['demo', 'maya'],
  'demo sees only seed profiles, no real users');
select is_empty('select * from public.portfolio_holdings', 'demo cannot see real users'' holdings');
select throws_ok($$insert into public.follow_requests (requester_user_id, target_user_id) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'demo cannot send a follow request to a real user');
select lives_ok($$insert into public.follow_requests (requester_user_id, target_user_id) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2')$$,
  'demo can follow a seeded user');
select throws_ok($$insert into public.folders (user_id, name) values ('00000000-0000-0000-0000-0000000000a1', 'x')$$,
  '42501', null, 'demo cannot create rows for a real user');
update public.portfolio_holdings set amount = 999 where user_id = '00000000-0000-0000-0000-0000000000a1';
update public.follow_requests set status = 'accepted' where id = 7001;
delete from public.follow_requests where id = 7001;
select lives_ok($$insert into public.folders (user_id, name) values ('00000000-0000-0000-0000-0000000000d1', 'Demo list')$$,
  'demo can create its own watchlist');
select lives_ok($$update public.profiles set portfolio_public = true where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'demo can toggle its own portfolio visibility');
select throws_ok($$update public.profiles set username = 'hacked' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'demo cannot change its username');
select throws_ok($$update public.profiles set name = 'hacked' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'demo cannot change its display name');
select throws_ok($$update public.profiles set avatar_url = 'https://x' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'demo cannot change its avatar');
delete from public.profiles where id = '00000000-0000-0000-0000-0000000000d1';
select pg_temp.logout();

select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'), 1,
  'demo cannot delete its profile');
select is((select amount::int from public.portfolio_holdings where folder_id = 8001), 1,
  'demo cannot change a real user''s holdings');
select is((select status from public.follow_requests where id = 7001), 'pending',
  'demo cannot accept or delete follow requests between real users');

-- auth.users guard (Supabase Auth writes these columns itself)
select throws_ok($$update auth.users set encrypted_password = 'new' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'demo password cannot be changed');
select throws_ok($$update auth.users set email = 'me@evil.test' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'demo email cannot be changed');
select throws_ok($$update auth.users set email_change = 'me@evil.test' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'demo cannot start an email change');
select lives_ok($$update auth.users set last_sign_in_at = now() where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'demo can still sign in (sign-in timestamps update)');
select lives_ok($$update auth.users set encrypted_password = 'new' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'real users can still change their password');

-- ---------------------------------------------------------------- real users
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select results_eq('select username from public.profiles order by username', array['alice', 'bob'],
  'real users don''t see demo or seed users');
select throws_ok($$insert into public.follow_requests (requester_user_id, target_user_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1')$$,
  '42501', null, 'real users cannot follow the demo user');
select lives_ok($$update public.profiles set name = 'Alice B' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'real users can still edit their profile');
select throws_ok($$update public.follow_requests set requester_user_id = '00000000-0000-0000-0000-0000000000a1' where id = 7001$$,
  '42501', null, 'a target cannot rewrite who sent a request');
select lives_ok($$update public.follow_requests set status = 'accepted' where id = 7001$$,
  'the target can accept a follow request');
select pg_temp.logout();
select is((select status from public.follow_requests where id = 7001), 'accepted',
  'accepting updates the status');

select * from finish();
rollback;
