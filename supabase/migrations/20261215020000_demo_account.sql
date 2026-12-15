-- Demo account and seed users, plus a follow-request fix.
--
-- scripts/seed_demo.py creates a shared demo login and a few sample investors
-- with the service-role key. They are marked in auth.users.raw_app_meta_data:
--   {"seed": true}                -- every seeded user
--   {"seed": true, "demo": true}  -- the shared demo login
-- app_metadata can only be set with the service-role key, so nobody can mark
-- themselves as seed or demo.
--
-- Rules added here:
--   1. Seed users and real users can't see or follow each other (separate worlds).
--   2. The demo user can't change its email, password, phone, name, username or
--      avatar, delete its profile, or upload files.
--   3. Follow requests (everyone): only the requester can create one, always as
--      'pending'; only the target can accept or reject it. Before this, a requester
--      could mark their own request 'accepted' and read the target's public portfolio.

-- ---------------------------------------------------------------- helpers
create or replace function public.is_seed_user(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce((select (u.raw_app_meta_data ->> 'seed')::boolean
                       from auth.users u where u.id = uid), false)
$$;

create or replace function public.is_demo_user()
returns boolean
language sql
stable
set search_path = ''
as $$
    select coalesce((auth.jwt() -> 'app_metadata' ->> 'demo')::boolean, false)
$$;

revoke execute on function public.is_seed_user(uuid) from public, anon;
grant execute on function public.is_seed_user(uuid) to authenticated, service_role;
revoke execute on function public.is_demo_user() from public, anon;
grant execute on function public.is_demo_user() to authenticated, service_role;

-- ---------------------------------------------------------------- 1. separate worlds
create policy "Seed and real users cannot see each other"
    on public.profiles as restrictive for select to authenticated
    using (public.is_seed_user(id) = public.is_seed_user(auth.uid()));

create policy "Seed and real users cannot follow each other"
    on public.follow_requests as restrictive for insert to authenticated
    with check (public.is_seed_user(target_user_id) = public.is_seed_user(auth.uid()));

-- ---------------------------------------------------------------- 3. follow requests
drop policy if exists "Involved parties can manage follow requests" on public.follow_requests;

create policy "Involved parties can read follow requests"
    on public.follow_requests for select to authenticated
    using (auth.uid() = requester_user_id or auth.uid() = target_user_id);

create policy "Users can send pending follow requests"
    on public.follow_requests for insert to authenticated
    with check (auth.uid() = requester_user_id
                and target_user_id <> requester_user_id
                and status = 'pending');

create policy "Targets can accept or reject follow requests"
    on public.follow_requests for update to authenticated
    using (auth.uid() = target_user_id)
    with check (auth.uid() = target_user_id
                and status in ('pending', 'accepted', 'rejected'));

create policy "Involved parties can delete follow requests"
    on public.follow_requests for delete to authenticated
    using (auth.uid() = requester_user_id or auth.uid() = target_user_id);

-- The app only ever updates `status`; stop clients rewriting who follows whom.
revoke update on public.follow_requests from authenticated;
grant update (status) on public.follow_requests to authenticated;

-- ---------------------------------------------------------------- 2. demo restrictions
create policy "Demo user cannot delete its profile"
    on public.profiles as restrictive for delete to authenticated
    using (not public.is_demo_user());

create or replace function public.guard_demo_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if public.is_demo_user()
       and (new.username, new.name, new.display_name, new.avatar_url)
           is distinct from (old.username, old.name, old.display_name, old.avatar_url) then
        raise exception 'The demo account''s profile can''t be edited.'
            using errcode = '42501';
    end if;
    return new;
end;
$$;

create trigger guard_demo_profile
    before update on public.profiles
    for each row execute function public.guard_demo_profile();

-- Auth updates auth.users itself (as supabase_auth_admin), so this guard is a
-- trigger there. Sign-ins only touch timestamps, so they still work.
create or replace function public.guard_demo_auth_user()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if coalesce((old.raw_app_meta_data ->> 'demo')::boolean, false)
       and (new.email, new.email_change, new.encrypted_password, new.phone, new.phone_change)
           is distinct from (old.email, old.email_change, old.encrypted_password, old.phone, old.phone_change) then
        raise exception 'The demo account''s email, phone and password can''t be changed.'
            using errcode = '42501';
    end if;
    return new;
end;
$$;

create trigger guard_demo_auth_user
    before update on auth.users
    for each row execute function public.guard_demo_auth_user();

-- Avatars live in Storage. Only add the policy where the storage schema exists
-- (a local stack started without Storage doesn't have it).
do $$
begin
    if to_regclass('storage.objects') is not null then
        execute $p$create policy "Demo user cannot upload files"
            on storage.objects as restrictive for insert to authenticated
            with check (not public.is_demo_user())$p$;
        execute $p$create policy "Demo user cannot overwrite files"
            on storage.objects as restrictive for update to authenticated
            using (not public.is_demo_user())$p$;
    end if;
end $$;
