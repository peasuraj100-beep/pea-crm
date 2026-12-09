-- Apply this migration in the Supabase SQL Editor.
-- The API uses the service_role key only on the server to create staff profiles.
-- Authenticated users need SELECT to verify their own profile and admin role.
-- RLS policies remain enabled and continue to enforce row-level access.

grant usage on schema public to authenticated, service_role;
grant select on table public.profiles to authenticated;
grant all privileges on table public.profiles to service_role;

-- Keep the normal signed-in admin workflow subject to the existing RLS policies.
-- Do not grant broad profile write access to the authenticated role here.
