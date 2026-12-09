-- Run once in the Supabase SQL Editor as the project database owner.
-- Creates staff profile rows through a narrowly scoped SECURITY DEFINER function.
-- The function is intentionally executable only by the server-side service_role.
-- It does not disable RLS or grant profile INSERT to authenticated users.

create or replace function public.create_staff_profile(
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

-- Refresh PostgREST so the RPC is immediately available.
notify pgrst, 'reload schema';
