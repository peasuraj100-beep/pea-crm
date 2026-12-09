-- Run in Supabase SQL Editor. Review before production use.
create extension if not exists pgcrypto;
create type public.app_role as enum ('admin','staff');
create type public.call_status as enum ('red','yellow','green','black','cnr');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text,
  role public.app_role not null default 'staff',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.students (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  email text,
  roll_number text,
  address text,
  college_name text,
  assigned_to uuid references public.profiles(id),
  status public.call_status,
  student_level text check (student_level in ('Class 11','Class 12','Dropper') or student_level is null),
  intended_course text check (intended_course in ('Medical','Engineering','CSIT','Other') or intended_course is null),
  remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.call_logs (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  staff_id uuid not null references public.profiles(id),
  status public.call_status not null,
  student_level text,
  intended_course text,
  remarks text,
  created_at timestamptz not null default now()
);
create table public.assignment_history (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  old_assignee uuid references public.profiles(id),
  new_assignee uuid references public.profiles(id),
  changed_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index students_assigned_idx on public.students(assigned_to);
create index call_logs_staff_date_idx on public.call_logs(staff_id,created_at desc);
create index call_logs_student_idx on public.call_logs(student_id);

create or replace function public.current_role()
returns public.app_role language sql stable security definer set search_path=public
as $$ select role from public.profiles where id=auth.uid() and active=true $$;
create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and active=true) $$;

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.call_logs enable row level security;
alter table public.assignment_history enable row level security;

create policy "users see own profile; admins see all" on public.profiles for select
using (id=auth.uid() or public.current_role()='admin');
create policy "admins manage profiles" on public.profiles for all
using (public.current_role()='admin') with check (public.current_role()='admin');

create policy "staff see assigned students; admins see all" on public.students for select
using (public.current_role()='admin' or (public.current_role()='staff' and assigned_to=auth.uid()));
create policy "admins insert students" on public.students for insert
with check (public.current_role()='admin');
create policy "admins update all; staff update assigned records" on public.students for update
using (public.current_role()='admin' or (public.current_role()='staff' and assigned_to=auth.uid()))
with check (public.current_role()='admin' or (public.current_role()='staff' and assigned_to=auth.uid()));
create policy "admins delete students" on public.students for delete
using (public.current_role()='admin');

create policy "staff see own call logs; admins see all" on public.call_logs for select
using (public.current_role()='admin' or staff_id=auth.uid());
create policy "staff log calls only for assigned students" on public.call_logs for insert
with check (
  staff_id=auth.uid() and exists (
    select 1 from public.students s where s.id=student_id and s.assigned_to=auth.uid()
  )
);
create policy "no call log edits" on public.call_logs for update using (false);
create policy "no call log deletes" on public.call_logs for delete using (false);

create policy "admins see assignment history" on public.assignment_history for select
using (public.current_role()='admin');
create policy "admins create assignment history" on public.assignment_history for insert
with check (public.current_role()='admin' and changed_by=auth.uid());

-- Automatically append assignment changes made by admins.
create or replace function public.log_assignment_change()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 if old.assigned_to is distinct from new.assigned_to then
  insert into public.assignment_history(student_id,old_assignee,new_assignee,changed_by)
  values(new.id,old.assigned_to,new.assigned_to,auth.uid());
 end if;
 return new;
end $$;
create trigger students_assignment_audit after update of assigned_to on public.students
for each row execute function public.log_assignment_change();

-- Bootstrap an administrator after creating the first Auth user:
-- update public.profiles set role='admin' where id='<AUTH-USER-UUID>';
-- Create the matching profile row first; see README.
