-- Invite-only sign-up.
--
-- A new account needs a valid invite code. The check runs inside Supabase Auth
-- through the "Before User Created" hook, so it can't be skipped from the browser.
-- Turn the hook on in the dashboard: Authentication > Hooks > Before User Created
-- > Postgres > public.hook_require_invite_code.
--
-- Create a code (SQL editor):
--   insert into public.invite_codes (code, uses_left, note) values ('FRIEND-1234', 1, 'for Mint');
-- Optional expiry: add expires_at, e.g. now() + interval '7 days'.
--
-- Users created through the admin API with the service-role key (scripts/seed_demo.py,
-- or "Add user" in the dashboard) don't go through this hook, so they need no code.

create table public.invite_codes (
    code       text primary key check (code = upper(trim(code)) and length(code) >= 6),
    uses_left  int not null default 1 check (uses_left >= 0),
    expires_at timestamptz null,
    note       text null,
    used_by    uuid[] not null default '{}',
    created_at timestamptz not null default now()
);

comment on table public.invite_codes is
    'Sign-up invite codes, checked by the before-user-created auth hook. No client access.';

-- RLS on with no policies: browsers (anon/authenticated) can't list or guess codes.
alter table public.invite_codes enable row level security;
revoke all on public.invite_codes from anon, authenticated;

create or replace function public.hook_require_invite_code(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_code     text := upper(trim(coalesce(event #>> '{user,user_metadata,invite_code}', '')));
    v_user_id  uuid := (event #>> '{user,id}')::uuid;
begin
    if v_code = '' then
        return jsonb_build_object('error', jsonb_build_object(
            'http_code', 403,
            'message', 'An invite code is required to sign up.'));
    end if;

    -- Atomic: use up one slot only if the code exists, has uses left and hasn't expired.
    update public.invite_codes
       set uses_left = uses_left - 1,
           used_by   = used_by || v_user_id
     where code = v_code
       and uses_left > 0
       and (expires_at is null or expires_at > now());

    if not found then
        return jsonb_build_object('error', jsonb_build_object(
            'http_code', 403,
            'message', 'That invite code is invalid, used up or expired.'));
    end if;

    return '{}'::jsonb;
end;
$$;

-- Only Supabase Auth may call the hook.
revoke execute on function public.hook_require_invite_code(jsonb) from public, anon, authenticated;
grant execute on function public.hook_require_invite_code(jsonb) to supabase_auth_admin;
