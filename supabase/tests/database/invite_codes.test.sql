-- Invite-code sign-up hook (public.hook_require_invite_code).
-- The hook is called with the same JSON shape Supabase Auth sends.
-- An end-to-end check through the real Auth API is in supabase/tests/auth/signup_requires_invite.sh.
begin;
create extension if not exists pgtap with schema extensions;

select plan(13);

create function pg_temp.event(code text, uid uuid default gen_random_uuid()) returns jsonb
language sql as $$
  select jsonb_build_object('metadata', jsonb_build_object('name', 'before-user-created'),
    'user', jsonb_build_object('id', uid, 'email', 'new@test.local',
      'app_metadata', '{"provider":"email"}'::jsonb,
      'user_metadata', case when code is null then '{}'::jsonb else jsonb_build_object('invite_code', code) end))
$$;

insert into public.invite_codes (code, uses_left, expires_at) values
  ('GOOD-CODE', 1, null),
  ('TWO-USES', 2, null),
  ('OLD-CODE', 5, now() - interval '1 day'),
  ('EMPTY-CODE', 0, null);

-- rejections
select is(public.hook_require_invite_code(pg_temp.event(null)) #>> '{error,http_code}', '403',
  'sign-up without an invite code is rejected');
select is(public.hook_require_invite_code(pg_temp.event('   ')) #>> '{error,http_code}', '403',
  'a blank invite code is rejected');
select is(public.hook_require_invite_code(pg_temp.event('NOPE-NOPE')) #>> '{error,http_code}', '403',
  'an unknown invite code is rejected');
select is(public.hook_require_invite_code(pg_temp.event('OLD-CODE')) #>> '{error,http_code}', '403',
  'an expired invite code is rejected');
select is(public.hook_require_invite_code(pg_temp.event('EMPTY-CODE')) #>> '{error,http_code}', '403',
  'a used-up invite code is rejected');
select is((select uses_left from public.invite_codes where code = 'OLD-CODE'), 5,
  'a rejected sign-up does not use up the code');

-- acceptance
select is(public.hook_require_invite_code(pg_temp.event(' good-code ', '00000000-0000-0000-0000-00000000aaaa')), '{}'::jsonb,
  'a valid code is accepted (case and spaces ignored)');
select is((select uses_left from public.invite_codes where code = 'GOOD-CODE'), 0,
  'accepting a code uses it up');
select is((select used_by from public.invite_codes where code = 'GOOD-CODE'), array['00000000-0000-0000-0000-00000000aaaa'::uuid],
  'the new user id is recorded in used_by');
select is(public.hook_require_invite_code(pg_temp.event('GOOD-CODE')) #>> '{error,http_code}', '403',
  'a single-use code cannot be used twice');
select is(public.hook_require_invite_code(pg_temp.event('TWO-USES')) || public.hook_require_invite_code(pg_temp.event('TWO-USES')), '{}'::jsonb,
  'a two-use code works twice');

-- browsers can't see codes or call the hook
set local role authenticated;
select throws_ok('select * from public.invite_codes', '42501', null,
  'signed-in users cannot read invite codes');
select throws_ok($$select public.hook_require_invite_code('{}'::jsonb)$$, '42501', null,
  'signed-in users cannot call the hook directly');
reset role;

select * from finish();
rollback;
