-- =========================================================================
-- ClassPilot SaaS - Phase 5: Attendance Tracking Migration
-- File: supabase/migrations/20261223160000_add_attendance_table.sql
-- Description: Multi-tenant daily student attendance tracking per batch.
-- Features: Composite FK tenant integrity, unique daily constraint,
--           performance indexes, auto-updating timestamps, and strict RLS.
-- =========================================================================

-- 1. ATTENDANCE TABLE
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  batch_id uuid not null,
  student_id uuid not null,
  attendance_date date not null,
  status text not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint attendance_status_check
    check (status in ('present', 'absent', 'late')),

  -- Prevent duplicate attendance entries for the same student in a batch on a given date
  constraint attendance_unique_daily
    unique (academy_id, batch_id, student_id, attendance_date),

  -- Composite foreign keys ensuring batch and student belong to the SAME academy
  constraint attendance_batch_fk
    foreign key (batch_id, academy_id)
    references public.batches(id, academy_id) on delete cascade,
  constraint attendance_student_fk
    foreign key (student_id, academy_id)
    references public.students(id, academy_id) on delete cascade
);

comment on table public.attendance is 'Daily attendance records per student and batch within an academy.';
comment on column public.attendance.status is 'Attendance status: present, absent, or late.';

-- 2. INDEXES (Foreign Keys & Common Query Patterns)
create index if not exists idx_attendance_academy_id
  on public.attendance (academy_id);

create index if not exists idx_attendance_batch_id
  on public.attendance (batch_id);

create index if not exists idx_attendance_student_id
  on public.attendance (student_id);

create index if not exists idx_attendance_batch_date
  on public.attendance (academy_id, batch_id, attendance_date);

create index if not exists idx_attendance_academy_date_status
  on public.attendance (academy_id, attendance_date, status);

-- 3. AUTO-UPDATING TIMESTAMP TRIGGER
-- Reuses public.set_updated_at() created in the initial schema migration.
create or replace trigger trg_attendance_updated_at
  before update on public.attendance
  for each row execute function public.set_updated_at();

-- 4. ROW LEVEL SECURITY (RLS) POLICIES
alter table public.attendance enable row level security;
alter table public.attendance force row level security;

create policy "attendance_select_member"
  on public.attendance
  for select
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  );

create policy "attendance_insert_member"
  on public.attendance
  for insert
  to authenticated
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "attendance_update_member"
  on public.attendance
  for update
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  )
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "attendance_delete_admin"
  on public.attendance
  for delete
  to authenticated
  using (
    public.is_academy_admin(academy_id)
  );

