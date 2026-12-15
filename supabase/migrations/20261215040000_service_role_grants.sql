-- Make sure the service-role key can read and write the app tables.
-- scripts/seed_demo.py and the nightly reset use it. New Supabase projects
-- grant this by default, but the production project didn't have it on
-- public.profiles (seed run failed with "permission denied for table profiles").
-- service_role bypasses RLS and is never used in the browser.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
