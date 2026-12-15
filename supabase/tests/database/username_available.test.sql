-- public.is_username_available: the sign-up form's "username taken" check.
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'alice@test.local', '{"username":"alice","name":"Alice"}');

set local role anon;
select is(public.is_username_available('alice'), false, 'a taken username is reported as taken');
select is(public.is_username_available('  ALICE '), false, 'the check ignores case and spaces');
select is(public.is_username_available('newname'), true, 'a free username is reported as free');
select is_empty('select * from public.profiles', 'visitors still cannot read profiles');
reset role;

set local role authenticated;
select is(public.is_username_available('alice'), false, 'signed-in users can use the check too');
reset role;

select * from finish();
rollback;
