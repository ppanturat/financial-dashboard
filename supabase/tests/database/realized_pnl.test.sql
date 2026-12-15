-- Realized P/L (migration *_realized_pnl.sql): owners can add to their own
-- portfolio's total; nobody can touch another user's.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end $$;

insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000a101', 'ra@test.local', 'x', '{"username":"ra","name":"Ra"}'),
  ('00000000-0000-0000-0000-00000000b202', 'rb@test.local', 'x', '{"username":"rb","name":"Rb"}');

insert into public.portfolio_folders (id, user_id, name, is_public) values
  (9101, '00000000-0000-0000-0000-00000000a101', 'A main', true),
  (9202, '00000000-0000-0000-0000-00000000b202', 'B main', true);

select is((select realized_pnl from public.portfolio_folders where id = 9101), 0::numeric,
  'new portfolios start at 0 realized P/L');

select pg_temp.login('00000000-0000-0000-0000-00000000a101');
select is(public.record_realized_pnl(9101, 150.5), 150.5::numeric, 'owner records a gain');
select is(public.record_realized_pnl(9101, -50.5), 100::numeric, 'a loss is subtracted');
select is(public.record_realized_pnl(9202, 1000), null, 'cannot add to another user''s portfolio');

select pg_temp.login('00000000-0000-0000-0000-00000000b202');
select is(public.record_realized_pnl(9101, -100), null, 'other user cannot change it either');

reset role;
select is((select realized_pnl from public.portfolio_folders where id = 9202), 0::numeric,
  'B''s total is untouched');

select * from finish();
rollback;
