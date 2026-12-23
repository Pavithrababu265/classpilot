-- =========================================================================
-- ClassPilot SaaS - Phase 7: Trainers / Staff Management Migration
-- File: supabase/migrations/20261223170000_add_trainers_table.sql
-- Description: Multi-tenant faculty/trainer directory for an academy.
-- Features: Tenant isolation FK, status check constraint, performance
--           indexes, auto-updating timestamps, and strict RLS policies.
-- =========================================================================

-- 1. TRAINERS TABLE
create table if not exists public.trainers (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  specialization text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint trainers_status_check
    check (status in ('active', 'inactive')),
  constraint trainers_id_academy_unique
    unique (id, academy_id)
);

comment on table public.trainers is 'Faculty, teachers, and trainers belonging to an academy.';
comment on column public.trainers.status is 'Trainer status: active or inactive.';

-- 2. INDEXES (Foreign Keys & Common Query Patterns)
create index if not exists idx_trainers_academy_id
  on public.trainers (academy_id);

create index if not exists idx_trainers_academy_status
  on public.trainers (academy_id, status);

create index if not exists idx_trainers_academy_name
  on public.trainers (academy_id, full_name);

-- 3. AUTO-UPDATING TIMESTAMP TRIGGER
-- Reuses public.set_updated_at() created in the initial schema migration.
create or replace trigger trg_trainers_updated_at
  before update on public.trainers
  for each row execute function public.set_updated_at();

-- 4. ROW LEVEL SECURITY (RLS) POLICIES
alter table public.trainers enable row level security;
alter table public.trainers force row level security;

create policy "trainers_select_member"
  on public.trainers
  for select
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  );

create policy "trainers_insert_member"
  on public.trainers
  for insert
  to authenticated
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "trainers_update_member"
  on public.trainers
  for update
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  )
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "trainers_delete_admin"
  on public.trainers
  for delete
  to authenticated
  using (
    public.is_academy_admin(academy_id)
  );

