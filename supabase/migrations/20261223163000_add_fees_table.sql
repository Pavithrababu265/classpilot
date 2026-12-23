-- =========================================================================
-- ClassPilot SaaS - Phase 6: Fees & Payments Management Migration
-- File: supabase/migrations/20261223163000_add_fees_table.sql
-- Description: Multi-tenant fee ledger and payment tracking per student.
-- Features: Composite FK tenant integrity, non-negative amount checks,
--           performance indexes, auto-updating timestamps, and strict RLS.
-- =========================================================================

-- 1. FEES TABLE
create table if not exists public.fees (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  student_id uuid not null,
  course_id uuid,
  amount_due numeric(10,2) not null,
  amount_paid numeric(10,2) not null default 0.00,
  due_date date not null,
  status text not null default 'pending',
  payment_method text,
  notes text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint fees_amount_due_check
    check (amount_due >= 0),
  constraint fees_amount_paid_check
    check (amount_paid >= 0),
  constraint fees_amount_paid_lte_due_check
    check (amount_paid <= amount_due),
  constraint fees_status_check
    check (status in ('paid', 'partial', 'pending', 'overdue')),

  -- Composite foreign keys ensuring student and course belong to the SAME academy
  constraint fees_student_fk
    foreign key (student_id, academy_id)
    references public.students(id, academy_id) on delete cascade,
  constraint fees_course_fk
    foreign key (course_id, academy_id)
    references public.courses(id, academy_id) on delete set null (course_id)
);

comment on table public.fees is 'Student fee obligations, installments, and payment tracking within an academy.';
comment on column public.fees.status is 'Fee payment status: paid, partial, pending, or overdue.';

-- 2. INDEXES (Foreign Keys & Common Query Patterns)
create index if not exists idx_fees_academy_id
  on public.fees (academy_id);

create index if not exists idx_fees_student_id
  on public.fees (student_id);

create index if not exists idx_fees_course_id
  on public.fees (course_id);

create index if not exists idx_fees_academy_status_due_date
  on public.fees (academy_id, status, due_date);

create index if not exists idx_fees_academy_paid_at
  on public.fees (academy_id, paid_at);

-- 3. AUTO-UPDATING TIMESTAMP TRIGGER
-- Reuses public.set_updated_at() created in the initial schema migration.
create or replace trigger trg_fees_updated_at
  before update on public.fees
  for each row execute function public.set_updated_at();

-- 4. ROW LEVEL SECURITY (RLS) POLICIES
alter table public.fees enable row level security;
alter table public.fees force row level security;

create policy "fees_select_member"
  on public.fees
  for select
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  );

create policy "fees_insert_member"
  on public.fees
  for insert
  to authenticated
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "fees_update_member"
  on public.fees
  for update
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  )
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "fees_delete_admin"
  on public.fees
  for delete
  to authenticated
  using (
    public.is_academy_admin(academy_id)
  );

