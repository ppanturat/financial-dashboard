-- Lets the sign-up form check whether a username is taken without being able
-- to read profiles (visitors aren't signed in, and profiles aren't public).
-- Returns only true/false, never profile data.
create or replace function public.is_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select not exists (
        select 1 from public.profiles
         where lower(username) = lower(trim(p_username))
    )
$$;

revoke execute on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;
