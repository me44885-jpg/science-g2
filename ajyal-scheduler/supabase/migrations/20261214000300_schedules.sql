-- =====================================================================
-- 0003: تشغيلات المحرك، الإصدارات، الحصص، المناوبات، المشكلات، سجل التعديل
-- =====================================================================

create table public.schedule_runs (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  academic_year_id  uuid not null references public.academic_years(id) on delete cascade,
  status            text not null default 'queued' check (status in
                      ('queued','running','complete','complete_with_warnings','infeasible','failed','cancelled')),
  stage_ids         uuid[] not null default '{}',
  params            jsonb not null default '{}'::jsonb,   -- time_limit_s, seed, workers, base_version_id ...
  input_snapshot    jsonb,                                -- لقطة البيانات المجمّدة
  progress          smallint not null default 0 check (progress between 0 and 100),
  progress_message  text,
  objective         double precision,
  fairness_score    double precision,
  solver_stats      jsonb,
  summary           jsonb,
  error             text,
  created_by        uuid default auth.uid(),
  created_at        timestamptz not null default now(),
  started_at        timestamptz,
  finished_at       timestamptz
);
create index on public.schedule_runs (academic_year_id, created_at desc);

create table public.schedule_versions (
  id                 uuid primary key default gen_random_uuid(),
  school_id          uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  academic_year_id   uuid not null references public.academic_years(id) on delete cascade,
  run_id             uuid references public.schedule_runs(id) on delete set null,
  parent_version_id  uuid references public.schedule_versions(id) on delete set null,
  name               text not null,          -- الجدول الأول / المعدل / جدول الاختبارات
  kind               text not null default 'regular' check (kind in ('regular','revised','exams','temporary')),
  status             text not null default 'draft' check (status in ('draft','approved','archived')),
  valid_from         date,
  valid_to           date,
  fairness_score     double precision,
  metrics            jsonb,
  notes              text,
  created_by         uuid default auth.uid(),
  approved_by        uuid,
  approved_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index on public.schedule_versions (academic_year_id, status);
create trigger t_touch before update on public.schedule_versions for each row execute function app.touch_updated_at();

-- الحصة مرتبطة بـ (اليوم، رقم الحصة) لا بالوقت؛ الوقت يأتي من ملف التوقيت الفعّال
create table public.schedule_entries (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  version_id      uuid not null references public.schedule_versions(id) on delete cascade,
  classroom_id    uuid not null references public.classrooms(id) on delete cascade,
  subject_id      uuid not null references public.subjects(id) on delete cascade,
  teacher_id      uuid references public.teachers(id) on delete set null,
  room_id         uuid references public.rooms(id) on delete set null,
  weekday         smallint not null check (weekday between 0 and 6),
  period_no       smallint not null check (period_no between 1 and 15),
  block_id        uuid,               -- يربط الحصتين المتصلتين
  is_locked       boolean not null default false,
  is_override     boolean not null default false,   -- تجاوز إداري لقيد إلزامي
  override_reason text,
  created_at      timestamptz not null default now(),
  unique (version_id, classroom_id, weekday, period_no),
  check (not is_override or override_reason is not null)
);
create index on public.schedule_entries (version_id, teacher_id);
create index on public.schedule_entries (version_id, room_id);

create table public.duty_assignments (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  version_id           uuid not null references public.schedule_versions(id) on delete cascade,
  duty_requirement_id  uuid not null references public.duty_requirements(id) on delete cascade,
  teacher_id           uuid not null references public.teachers(id) on delete cascade,
  weekday              smallint not null check (weekday between 0 and 6),
  is_locked            boolean not null default false,
  is_override          boolean not null default false,
  override_reason      text,
  created_at           timestamptz not null default now(),
  unique (version_id, duty_requirement_id, weekday, teacher_id)
);
create index on public.duty_assignments (version_id, teacher_id);

create table public.schedule_issues (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  run_id      uuid references public.schedule_runs(id) on delete cascade,
  version_id  uuid references public.schedule_versions(id) on delete cascade,
  severity    text not null check (severity in ('hard','soft','info')),
  code        text not null,
  message     text not null,
  suggestion  text,
  details     jsonb not null default '{}'::jsonb,   -- teacher_ids, classroom_ids, subject_ids ...
  created_at  timestamptz not null default now(),
  check (run_id is not null or version_id is not null)
);
create index on public.schedule_issues (run_id);
create index on public.schedule_issues (version_id);

create table public.schedule_change_log (
  id               uuid primary key default gen_random_uuid(),
  school_id        uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  version_id       uuid not null references public.schedule_versions(id) on delete cascade,
  actor            uuid default auth.uid(),
  action           text not null,          -- move / swap / assign_duty / unassign / lock ...
  before           jsonb,
  after            jsonb,
  override_reason  text,
  created_at       timestamptz not null default now()
);
create index on public.schedule_change_log (version_id, created_at desc);

-- ---------------------------------------------------------------------
-- اعتماد الجدول: للمدير فقط، ولا اعتماد مع تعارضات إلزامية غير مبررة
-- ---------------------------------------------------------------------
create or replace function app.guard_version_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    if auth.uid() is not null and not app.can('schedule.approve') then
      raise exception 'اعتماد الجدول يتطلب صلاحية مدير النظام' using errcode = '42501';
    end if;
    if exists (select 1 from app.version_conflicts(new.id) c where not c.overridden) then
      raise exception 'لا يمكن اعتماد جدول يحتوي على تعارضات إلزامية' using errcode = '23514';
    end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;
  return new;
end $$;
