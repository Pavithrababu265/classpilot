-- =========================================================================
-- ClassPilot SaaS - Initial Multi-Tenant Database Migration
-- File: supabase/migrations/20261028145000_initial_multi_tenant_schema.sql
-- Description: Core multi-tenant schema for tuition and coaching academies.
-- Tables: academies, profiles, courses, batches, students
-- Features: Strict tenant isolation (RLS), composite FK integrity, 
--           performance indexes, and auto-updating timestamps.
-- =========================================================================

-- 1. EXTENSIONS & UTILITIES
create extension if not exists "pgcrypto";

-- Reusable trigger function to bump updated_at timestamp on row changes
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =========================================================================
-- 2. ACADEMIES TABLE (Tenant Root)
-- =========================================================================
create table if not exists public.academies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null,
  email text,
  phone text,
  address text,
  currency text not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academies_slug_unique unique (slug),
  constraint academies_slug_format check (slug ~ '^[a-z0-9-]+$')
);

comment on table public.academies is 'Root tenant table representing tuition and coaching academy organizations.';
comment on column public.academies.slug is 'Human-readable unique identifier for academy URL or subdomain routing.';

-- =========================================================================
-- 3. PROFILES TABLE (Linked to Supabase Auth Users)
-- =========================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  academy_id uuid not null references public.academies(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text,
  role text not null default 'staff',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_check check (role in ('owner', 'admin', 'trainer', 'staff')),
  constraint profiles_user_academy_unique unique (id, academy_id)
);

comment on table public.profiles is 'Academy staff, directors, trainers, and administrators linked to auth.users.';
comment on column public.profiles.role is 'Role within academy: owner (full access), admin, trainer, or staff.';

-- =========================================================================
-- 4. TENANT AUTHORIZATION HELPER FUNCTIONS
-- =========================================================================

-- Helper: Retrieve current authenticated user's verified academy_id
create or replace function public.get_user_academy_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.academy_id
  from public.profiles p
  where p.id = (select auth.uid())
    and p.is_active = true
  limit 1;
$$;

comment on function public.get_user_academy_id() is 'Returns the authenticated user''s verified academy_id from their profile.';

-- Helper: Verify whether current authenticated user belongs to the specified academy
create or replace function public.is_academy_member(target_academy_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.academy_id = target_academy_id
      and p.is_active = true
  );
$$;

comment on function public.is_academy_member(uuid) is 'Verifies whether the calling user belongs to the target academy.';

-- Helper: Verify whether current authenticated user is an owner or admin of the academy
create or replace function public.is_academy_admin(target_academy_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.academy_id = target_academy_id
      and p.role in ('owner', 'admin')
      and p.is_active = true
  );
$$;

comment on function public.is_academy_admin(uuid) is 'Verifies whether the calling user has administrative privileges for the target academy.';

-- =========================================================================
-- 5. COURSES TABLE
-- =========================================================================
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  name text not null,
  code text,
  description text,
  duration_weeks integer check (duration_weeks > 0),
  base_fee numeric(10,2) not null default 0.00 check (base_fee >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courses_academy_code_unique unique (academy_id, code),
  constraint courses_id_academy_unique unique (id, academy_id)
);

comment on table public.courses is 'Subject and course curriculum offerings for an academy.';

-- =========================================================================
-- 6. BATCHES TABLE
-- =========================================================================
create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  course_id uuid not null,
  trainer_id uuid,
  name text not null,
  code text not null,
  start_date date,
  end_date date,
  timing text,
  room text,
  max_capacity integer not null default 40 check (max_capacity > 0),
  status text not null default 'upcoming',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint batches_status_check check (status in ('upcoming', 'in-progress', 'completed', 'cancelled')),
  constraint batches_academy_code_unique unique (academy_id, code),
  constraint batches_id_academy_unique unique (id, academy_id),
  -- Composite foreign keys ensuring course and trainer belong to the SAME academy
  constraint batches_course_fk foreign key (course_id, academy_id)
    references public.courses(id, academy_id) on delete cascade,
  constraint batches_trainer_fk foreign key (trainer_id, academy_id)
    references public.profiles(id, academy_id) on delete set null
);

comment on table public.batches is 'Scheduled classes/cohorts for a specific course within an academy.';

-- =========================================================================
-- 7. STUDENTS TABLE
-- =========================================================================
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  primary_batch_id uuid,
  admission_number text,
  full_name text not null,
  email text,
  phone text,
  parent_name text,
  parent_phone text,
  date_of_birth date,
  gender text,
  current_grade text,
  school_name text,
  address text,
  status text not null default 'active',
  enrolled_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint students_status_check check (status in ('active', 'inactive', 'alumni', 'suspended')),
  constraint students_gender_check check (gender is null or gender in ('male', 'female', 'other')),
  constraint students_academy_admission_unique unique (academy_id, admission_number),
  constraint students_id_academy_unique unique (id, academy_id),
  -- Composite foreign key ensuring primary batch belongs to the SAME academy
  constraint students_batch_fk foreign key (primary_batch_id, academy_id)
    references public.batches(id, academy_id) on delete set null
);

comment on table public.students is 'Students enrolled in the tuition and coaching academy.';

-- =========================================================================
-- 8. INDEXES (Foreign Keys & Common Query Patterns)
-- =========================================================================

-- Profiles Indexes
create index if not exists idx_profiles_academy_id on public.profiles (academy_id);
create index if not exists idx_profiles_academy_role on public.profiles (academy_id, role);

-- Courses Indexes
create index if not exists idx_courses_academy_id on public.courses (academy_id);
create index if not exists idx_courses_academy_active on public.courses (academy_id, is_active);

-- Batches Indexes
create index if not exists idx_batches_academy_id on public.batches (academy_id);
create index if not exists idx_batches_course_id on public.batches (course_id);
create index if not exists idx_batches_trainer_id on public.batches (trainer_id);
create index if not exists idx_batches_academy_status on public.batches (academy_id, status);

-- Students Indexes
create index if not exists idx_students_academy_id on public.students (academy_id);
create index if not exists idx_students_primary_batch on public.students (primary_batch_id);
create index if not exists idx_students_academy_status on public.students (academy_id, status);
create index if not exists idx_students_academy_name on public.students (academy_id, full_name);

-- =========================================================================
-- 9. AUTO-UPDATING TIMESTAMP TRIGGERS
-- =========================================================================
create or replace trigger trg_academies_updated_at
  before update on public.academies
  for each row execute function public.set_updated_at();

create or replace trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace trigger trg_courses_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

create or replace trigger trg_batches_updated_at
  before update on public.batches
  for each row execute function public.set_updated_at();

create or replace trigger trg_students_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

-- =========================================================================
-- 10. ROW LEVEL SECURITY (RLS) POLICIES
-- =========================================================================

-- Enable RLS on all 5 tables
alter table public.academies enable row level security;
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.batches enable row level security;
alter table public.students enable row level security;

-- Force RLS even for table owners to avoid accidental bypass
alter table public.academies force row level security;
alter table public.profiles force row level security;
alter table public.courses force row level security;
alter table public.batches force row level security;
alter table public.students force row level security;

-- -------------------------------------------------------------------------
-- ACADEMIES POLICIES
-- -------------------------------------------------------------------------
create policy "academies_select_member"
  on public.academies
  for select
  to authenticated
  using (
    id = (select public.get_user_academy_id())
  );

create policy "academies_insert_authenticated"
  on public.academies
  for insert
  to authenticated
  with check (true);

create policy "academies_update_admin"
  on public.academies
  for update
  to authenticated
  using (
    public.is_academy_admin(id)
  )
  with check (
    public.is_academy_admin(id)
  );

-- -------------------------------------------------------------------------
-- PROFILES POLICIES
-- -------------------------------------------------------------------------
create policy "profiles_select_member"
  on public.profiles
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or academy_id = (select public.get_user_academy_id())
  );

create policy "profiles_insert_own_or_admin"
  on public.profiles
  for insert
  to authenticated
  with check (
    id = (select auth.uid())
    or public.is_academy_admin(academy_id)
  );

create policy "profiles_update_self_or_admin"
  on public.profiles
  for update
  to authenticated
  using (
    id = (select auth.uid())
    or public.is_academy_admin(academy_id)
  )
  with check (
    (id = (select auth.uid()) and academy_id = (select public.get_user_academy_id()))
    or public.is_academy_admin(academy_id)
  );

create policy "profiles_delete_admin"
  on public.profiles
  for delete
  to authenticated
  using (
    public.is_academy_admin(academy_id)
    and id <> (select auth.uid())
  );

-- -------------------------------------------------------------------------
-- COURSES POLICIES
-- -------------------------------------------------------------------------
create policy "courses_select_member"
  on public.courses
  for select
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  );

create policy "courses_insert_member"
  on public.courses
  for insert
  to authenticated
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "courses_update_member"
  on public.courses
  for update
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  )
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "courses_delete_admin"
  on public.courses
  for delete
  to authenticated
  using (
    public.is_academy_admin(academy_id)
  );

-- -------------------------------------------------------------------------
-- BATCHES POLICIES
-- -------------------------------------------------------------------------
create policy "batches_select_member"
  on public.batches
  for select
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  );

create policy "batches_insert_member"
  on public.batches
  for insert
  to authenticated
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "batches_update_member"
  on public.batches
  for update
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  )
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "batches_delete_admin"
  on public.batches
  for delete
  to authenticated
  using (
    public.is_academy_admin(academy_id)
  );

-- -------------------------------------------------------------------------
-- STUDENTS POLICIES
-- -------------------------------------------------------------------------
create policy "students_select_member"
  on public.students
  for select
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  );

create policy "students_insert_member"
  on public.students
  for insert
  to authenticated
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "students_update_member"
  on public.students
  for update
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  )
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "students_delete_admin"
  on public.students
  for delete
  to authenticated
  using (
    public.is_academy_admin(academy_id)
  );
