-- Run the ENTIRE script in the SQL Editor of the same Supabase project
-- configured by NEXT_PUBLIC_SUPABASE_URL in your deployed CRM.
begin;

-- Recreate the exact RPC signature expected by app/api/admin/users/route.ts.
drop function if exists public.create_staff_profile(uuid, text, text);

create function public.create_staff_profile(
  p_user_id uuid,
  p_username text,
  p_full_name text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if p_user_id is null then
    raise exception 'A valid Auth user ID is required';
  end if;
  if nullif(btrim(p_username), '') is null then
    raise exception 'Username is required';
  end if;
  if nullif(btrim(p_full_name), '') is null then
    raise exception 'Full name is required';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'The corresponding Supabase Auth user does not exist';
  end if;

  insert into public.profiles (id, username, full_name, role, active)
  values (p_user_id, btrim(p_username), btrim(p_full_name), 'staff', true);
end;
$function$;

revoke all on function public.create_staff_profile(uuid, text, text) from public;
revoke all on function public.create_staff_profile(uuid, text, text) from anon;
revoke all on function public.create_staff_profile(uuid, text, text) from authenticated;
grant usage on schema public to service_role;
grant execute on function public.create_staff_profile(uuid, text, text) to service_role;

-- PostgREST must reload after this transaction commits.
select pg_notify('pgrst', 'reload schema');

commit;

-- Verification: this must return exactly one row with the three named arguments.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'create_staff_profile';
