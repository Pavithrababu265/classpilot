-- =========================================================================
-- ClassPilot SaaS - Exams & Results Migration
-- File: supabase/migrations/20261223173000_add_exams_table.sql
-- Description: Multi-tenant exams and student exam results tracking.
-- Features: Composite FK tenant integrity, marks check constraints,
--           unique student-per-exam constraint, indexes, updated_at
--           triggers, and strict RLS policies.
-- =========================================================================

-- 1. EXAMS TABLE
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  title text not null,
  course_id uuid,
  batch_id uuid,
  exam_date date not null,
  max_marks numeric(6,2) not null default 100.00,
  passing_marks numeric(6,2) not null default 35.00,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint exams_max_marks_check
    check (max_marks > 0),
  constraint exams_passing_marks_check
    check (passing_marks >= 0 and passing_marks <= max_marks),
  constraint exams_id_academy_unique
    unique (id, academy_id),

  -- Composite foreign keys ensuring course and batch belong to the SAME academy
  constraint exams_course_fk
    foreign key (course_id, academy_id)
    references public.courses(id, academy_id) on delete set null (course_id),
  constraint exams_batch_fk
    foreign key (batch_id, academy_id)
    references public.batches(id, academy_id) on delete set null (batch_id)
);

comment on table public.exams is 'Scheduled exams, tests, and assessments for an academy.';

-- 2. EXAM RESULTS TABLE
create table if not exists public.exam_results (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  exam_id uuid not null,
  student_id uuid not null,
  marks_obtained numeric(6,2) not null,
  remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint exam_results_marks_check
    check (marks_obtained >= 0),
  constraint exam_results_unique_student
    unique (academy_id, exam_id, student_id),

  -- Composite foreign keys ensuring exam and student belong to the SAME academy
  constraint exam_results_exam_fk
    foreign key (exam_id, academy_id)
    references public.exams(id, academy_id) on delete cascade,
  constraint exam_results_student_fk
    foreign key (student_id, academy_id)
    references public.students(id, academy_id) on delete cascade
);

comment on table public.exam_results is 'Student scores and remarks per exam within an academy.';

-- 3. INDEXES (Foreign Keys & Common Query Patterns)
create index if not exists idx_exams_academy_id
  on public.exams (academy_id);

create index if not exists idx_exams_course_id
  on public.exams (course_id);

create index if not exists idx_exams_batch_id
  on public.exams (batch_id);

create index if not exists idx_exams_academy_date
  on public.exams (academy_id, exam_date desc);

create index if not exists idx_exam_results_academy_id
  on public.exam_results (academy_id);

create index if not exists idx_exam_results_exam_id
  on public.exam_results (exam_id);

create index if not exists idx_exam_results_student_id
  on public.exam_results (student_id);

-- 4. AUTO-UPDATING TIMESTAMP TRIGGERS
-- Reuses public.set_updated_at() created in the initial schema migration.
create or replace trigger trg_exams_updated_at
  before update on public.exams
  for each row execute function public.set_updated_at();

create or replace trigger trg_exam_results_updated_at
  before update on public.exam_results
  for each row execute function public.set_updated_at();

-- 5. ROW LEVEL SECURITY (RLS) POLICIES
alter table public.exams enable row level security;
alter table public.exams force row level security;

create policy "exams_select_member"
  on public.exams
  for select
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  );

create policy "exams_insert_member"
  on public.exams
  for insert
  to authenticated
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "exams_update_member"
  on public.exams
  for update
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  )
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "exams_delete_admin"
  on public.exams
  for delete
  to authenticated
  using (
    public.is_academy_admin(academy_id)
  );

alter table public.exam_results enable row level security;
alter table public.exam_results force row level security;

create policy "exam_results_select_member"
  on public.exam_results
  for select
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  );

create policy "exam_results_insert_member"
  on public.exam_results
  for insert
  to authenticated
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "exam_results_update_member"
  on public.exam_results
  for update
  to authenticated
  using (
    academy_id = (select public.get_user_academy_id())
  )
  with check (
    academy_id = (select public.get_user_academy_id())
  );

create policy "exam_results_delete_admin"
  on public.exam_results
  for delete
  to authenticated
  using (
    public.is_academy_admin(academy_id)
  );

