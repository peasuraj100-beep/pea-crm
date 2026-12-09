-- File-wise CRM datasets: each workbook keeps its own independent column definitions.
-- Run this migration in the Supabase SQL Editor after the existing schema.sql.

create table if not exists public.datasets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  source_filename text,
  columns jsonb not null default '[]'::jsonb,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint datasets_columns_is_array check (jsonb_typeof(columns) = 'array')
);

create table if not exists public.dataset_records (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references public.datasets(id) on delete cascade,
  row_data jsonb not null default '{}'::jsonb,
  assigned_to uuid references public.profiles(id),
  status public.call_status,
  student_level text check (student_level in ('Class 11','Class 12','Dropper') or student_level is null),
  intended_course text check (intended_course in ('Medical','Engineering','CSIT','Other') or intended_course is null),
  remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dataset_record_data_is_object check (jsonb_typeof(row_data) = 'object')
);

create table if not exists public.dataset_call_logs (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.dataset_records(id) on delete cascade,
  staff_id uuid not null references public.profiles(id),
  status public.call_status not null,
  remarks text,
  student_level text,
  intended_course text,
  created_at timestamptz not null default now()
);

create table if not exists public.dataset_assignment_history (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.dataset_records(id) on delete cascade,
  old_assignee uuid references public.profiles(id),
  new_assignee uuid references public.profiles(id),
  changed_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists datasets_created_by_idx on public.datasets(created_by);
create index if not exists dataset_records_dataset_idx on public.dataset_records(dataset_id);
create index if not exists dataset_records_assignee_idx on public.dataset_records(assigned_to);
create index if not exists dataset_call_logs_staff_date_idx on public.dataset_call_logs(staff_id, created_at desc);
create index if not exists dataset_call_logs_record_idx on public.dataset_call_logs(record_id);

alter table public.datasets enable row level security;
alter table public.dataset_records enable row level security;
alter table public.dataset_call_logs enable row level security;
alter table public.dataset_assignment_history enable row level security;

drop policy if exists "admins manage datasets" on public.datasets;
create policy "admins manage datasets" on public.datasets
for all using (public.current_role() = 'admin')
with check (public.current_role() = 'admin');

drop policy if exists "staff read datasets with assigned records" on public.datasets;
create policy "staff read datasets with assigned records" on public.datasets
for select using (
  public.current_role() = 'staff' and exists (
    select 1 from public.dataset_records r
    where r.dataset_id = datasets.id and r.assigned_to = auth.uid()
  )
);

drop policy if exists "staff see assigned dataset records; admins see all" on public.dataset_records;
create policy "staff see assigned dataset records; admins see all" on public.dataset_records
for select using (
  public.current_role() = 'admin'
  or (public.current_role() = 'staff' and assigned_to = auth.uid())
);

drop policy if exists "admins insert dataset records" on public.dataset_records;
create policy "admins insert dataset records" on public.dataset_records
for insert with check (public.current_role() = 'admin');

drop policy if exists "admins update all; staff update assigned dataset records" on public.dataset_records;
create policy "admins update all; staff update assigned dataset records" on public.dataset_records
for update using (
  public.current_role() = 'admin'
  or (public.current_role() = 'staff' and assigned_to = auth.uid())
) with check (
  public.current_role() = 'admin'
  or (public.current_role() = 'staff' and assigned_to = auth.uid())
);

drop policy if exists "admins delete dataset records" on public.dataset_records;
create policy "admins delete dataset records" on public.dataset_records
for delete using (public.current_role() = 'admin');

drop policy if exists "staff read own dataset call logs; admins read all" on public.dataset_call_logs;
create policy "staff read own dataset call logs; admins read all" on public.dataset_call_logs
for select using (public.current_role() = 'admin' or staff_id = auth.uid());

drop policy if exists "staff log calls for assigned dataset records" on public.dataset_call_logs;
create policy "staff log calls for assigned dataset records" on public.dataset_call_logs
for insert with check (
  staff_id = auth.uid() and exists (
    select 1 from public.dataset_records r
    where r.id = record_id and r.assigned_to = auth.uid()
  )
);

drop policy if exists "admins read dataset assignment history" on public.dataset_assignment_history;
create policy "admins read dataset assignment history" on public.dataset_assignment_history
for select using (public.current_role() = 'admin');

drop policy if exists "admins insert dataset assignment history" on public.dataset_assignment_history;
create policy "admins insert dataset assignment history" on public.dataset_assignment_history
for insert with check (public.current_role() = 'admin' and changed_by = auth.uid());

create or replace function public.log_dataset_assignment_change()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if old.assigned_to is distinct from new.assigned_to then
    insert into public.dataset_assignment_history(record_id, old_assignee, new_assignee, changed_by)
    values (new.id, old.assigned_to, new.assigned_to, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists dataset_records_assignment_audit on public.dataset_records;
create trigger dataset_records_assignment_audit
after update of assigned_to on public.dataset_records
for each row execute function public.log_dataset_assignment_change();

-- SQL privileges are separate from RLS policies; both must allow an operation.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.students to authenticated;
grant select, insert on public.call_logs to authenticated;
grant select, insert on public.assignment_history to authenticated;
grant select, insert, update, delete on public.datasets to authenticated;
grant select, insert, update, delete on public.dataset_records to authenticated;
grant select, insert on public.dataset_call_logs to authenticated;
grant select, insert on public.dataset_assignment_history to authenticated;
grant execute on function public.current_role() to authenticated;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.log_dataset_assignment_change() to authenticated;

-- Refresh PostgREST's schema cache so the new tables are immediately discoverable via the API.
notify pgrst, 'reload schema';
