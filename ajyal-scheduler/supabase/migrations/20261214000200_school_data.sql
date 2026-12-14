-- =====================================================================
-- 0002: بيانات المدرسة — المراحل، التوقيت، المعلمون، المواد، الفصول، الغرف
-- =====================================================================

-- اختصار لعمود المدرسة في كل جدول
-- (school_id مكرر عمدًا في كل جدول لتبسيط RLS وتسريعه)

-- ---------------------------------------------------------------------
-- المراحل الدراسية
-- ---------------------------------------------------------------------
create table public.stages (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  academic_year_id  uuid not null references public.academic_years(id) on delete cascade,
  code              text not null check (code in ('primary_lower','primary_upper','middle','secondary')),
  name              text not null,
  sort_order        smallint not null default 1,
  color             text not null default '#0E7C86',
  -- دقائق الانتقال المطلوبة للمعلم المشترك بين هذه المرحلة وغيرها
  transition_minutes smallint not null default 0 check (transition_minutes between 0 and 60),
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (academic_year_id, code)
);

-- أيام الدراسة لكل مرحلة (0 = الأحد ... 4 = الخميس)
create table public.stage_days (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  stage_id    uuid not null references public.stages(id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  is_active   boolean not null default true,
  unique (stage_id, weekday)
);

-- ملفات التوقيت (شتوي/صيفي/رمضان...) — الحصص مرتبطة برقمها لا بوقتها
create table public.timing_profiles (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  stage_id    uuid not null references public.stages(id) on delete cascade,
  name        text not null,                     -- التوقيت الشتوي
  valid_from  date,
  valid_to    date,
  is_default  boolean not null default false,
  is_active   boolean not null default true,     -- يدخل في فحص التعارض عند الجدولة
  created_at  timestamptz not null default now(),
  unique (stage_id, name)
);
create unique index timing_profiles_one_default on public.timing_profiles (stage_id) where is_default;

-- فترات اليوم: حصص، فسح، صلاة، طابور، فترات محجوبة
create table public.periods (
  id                 uuid primary key default gen_random_uuid(),
  school_id          uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  timing_profile_id  uuid not null references public.timing_profiles(id) on delete cascade,
  weekday            smallint check (weekday between 0 and 6),  -- null = جميع الأيام
  seq                smallint not null,                          -- الترتيب داخل اليوم
  kind               text not null check (kind in ('lesson','break','prayer','assembly','activity','blocked')),
  period_no          smallint,                                   -- رقم الحصة (للحصص فقط)
  label              text not null,
  start_time         time not null,
  end_time           time not null,
  check (end_time > start_time),
  check ((kind = 'lesson') = (period_no is not null))
);
create unique index periods_seq_uq on public.periods (timing_profile_id, coalesce(weekday, -1), seq);
create unique index periods_no_uq  on public.periods (timing_profile_id, coalesce(weekday, -1), period_no) where period_no is not null;
-- منع تداخل فترتين في اليوم نفسه داخل ملف التوقيت نفسه
alter table public.periods add constraint periods_no_overlap exclude using gist (
  timing_profile_id with =,
  (coalesce(weekday, -1)) with =,
  tsrange(('2000-01-01'::date + start_time), ('2000-01-01'::date + end_time)) with &&
);

-- ---------------------------------------------------------------------
-- الغرف والمرافق (مختبرات، مسبح، قاعات)
-- ---------------------------------------------------------------------
create table public.rooms (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  name        text not null,
  room_type   text not null default 'classroom',   -- lab_science_tech / pool / gym / classroom ...
  capacity    smallint,
  stage_ids   uuid[] not null default '{}',        -- فارغة = متاحة لكل المراحل
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (school_id, name)
);

-- ---------------------------------------------------------------------
-- المعلمون — سجل واحد للمعلم على مستوى المدرسة
-- ---------------------------------------------------------------------
create table public.teachers (
  id                     uuid primary key default gen_random_uuid(),
  school_id              uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  employee_code          text not null,
  full_name              text not null,
  short_name             text,                -- الاسم المختصر للطباعة في الخانات
  specialization         text,
  weekly_load_target     smallint not null default 24 check (weekly_load_target between 0 and 60),
  weekly_load_max        smallint not null default 24 check (weekly_load_max between 0 and 60),
  daily_max              smallint not null default 7  check (daily_max between 0 and 12),
  daily_min              smallint not null default 0  check (daily_min between 0 and 12),
  workdays               smallint[] not null default '{0,1,2,3,4}',
  can_do_duty            boolean not null default true,
  max_duties_per_week    smallint not null default 3 check (max_duties_per_week between 0 and 20),
  duty_stage_override_id uuid references public.stages(id) on delete set null,
  allow_overload         boolean not null default false,  -- موافقة إدارية لتجاوز النصاب
  notes                  text,
  is_active              boolean not null default true,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (school_id, employee_code),
  check (daily_min <= daily_max),
  check (weekly_load_target <= weekly_load_max or allow_overload)
);
create index on public.teachers (school_id, is_active);

create table public.teacher_stage_assignments (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  teacher_id        uuid not null references public.teachers(id) on delete cascade,
  stage_id          uuid not null references public.stages(id) on delete cascade,
  created_at        timestamptz not null default now(),
  unique (teacher_id, stage_id)
);
create index on public.teacher_stage_assignments (stage_id);

-- ---------------------------------------------------------------------
-- المواد
-- ---------------------------------------------------------------------
create table public.subjects (
  id                        uuid primary key default gen_random_uuid(),
  school_id                 uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  stage_id                  uuid not null references public.stages(id) on delete cascade,
  code                      text not null,
  name                      text not null,
  specialization            text,
  color                     text not null default '#2563EB',
  display_tag               text,              -- يُطبع داخل الخانة (مثل: وزاري/متقدمة/مستقبلية)
  default_weekly_periods    smallint not null default 1 check (default_weekly_periods between 0 and 20),
  double_periods_per_week   smallint not null default 0 check (double_periods_per_week between 0 and 10),
  allow_last_period         boolean not null default true,
  max_per_day               smallint not null default 2 check (max_per_day between 1 and 7),
  required_room_type        text,              -- مثال: lab_science_tech / pool
  notes                     text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (stage_id, code),
  check (double_periods_per_week * 2 <= default_weekly_periods)
);

create table public.teacher_subjects (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  teacher_id  uuid not null references public.teachers(id) on delete cascade,
  subject_id  uuid not null references public.subjects(id) on delete cascade,
  priority    smallint not null default 1,
  unique (teacher_id, subject_id)
);
create index on public.teacher_subjects (subject_id);

-- ---------------------------------------------------------------------
-- الفصول
-- ---------------------------------------------------------------------
create table public.classrooms (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  stage_id             uuid not null references public.stages(id) on delete cascade,
  grade                smallint not null check (grade between 1 and 12),
  section              text not null,                  -- أ، ب، ج ...
  code                 text not null,                  -- 4A
  name                 text not null,                  -- رابع/أ
  student_count        smallint,
  homeroom_teacher_id  uuid references public.teachers(id) on delete set null,
  print_notes          text,                            -- ملاحظات الطباعة: بوابة الدخول ووقت الخروج
  sort_order           smallint not null default 0,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (stage_id, code),
  unique (stage_id, name)
);

-- احتياج الفصل من كل مادة + الإسناد
create table public.class_subject_requirements (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  classroom_id    uuid not null references public.classrooms(id) on delete cascade,
  subject_id      uuid not null references public.subjects(id) on delete cascade,
  weekly_periods  smallint not null check (weekly_periods between 0 and 20),
  double_periods  smallint not null default 0 check (double_periods between 0 and 10),
  teacher_id      uuid references public.teachers(id) on delete set null,  -- null = يختار المحرك من المؤهلين
  lock_teacher    boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (classroom_id, subject_id),
  check (double_periods * 2 <= weekly_periods)
);
create index on public.class_subject_requirements (teacher_id);

-- المادة والفصل يجب أن يكونا من المرحلة نفسها، والمعلم مؤهلًا ومرتبطًا بالمرحلة
create or replace function app.check_requirement() returns trigger
language plpgsql as $$
declare v_class_stage uuid; v_subj_stage uuid;
begin
  select stage_id into v_class_stage from public.classrooms where id = new.classroom_id;
  select stage_id into v_subj_stage  from public.subjects   where id = new.subject_id;
  if v_class_stage <> v_subj_stage then
    raise exception 'المادة لا تتبع مرحلة الفصل' using errcode = '23514';
  end if;
  if new.teacher_id is not null then
    if not exists (select 1 from public.teacher_subjects
                    where teacher_id = new.teacher_id and subject_id = new.subject_id) then
      raise exception 'المعلم غير مؤهل لتدريس هذه المادة' using errcode = '23514';
    end if;
    if not exists (select 1 from public.teacher_stage_assignments
                    where teacher_id = new.teacher_id and stage_id = v_class_stage) then
      raise exception 'المعلم غير مرتبط بمرحلة هذا الفصل' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create trigger t_check_requirement before insert or update on public.class_subject_requirements
  for each row execute function app.check_requirement();

-- ---------------------------------------------------------------------
-- توفر المعلمين وتفضيلاتهم
-- ---------------------------------------------------------------------
create table public.teacher_availability (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  teacher_id  uuid not null references public.teachers(id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  start_time  time not null,
  end_time    time not null,
  is_hard     boolean not null default true,   -- false = يُفضّل تجنبه فقط
  reason      text,
  created_at  timestamptz not null default now(),
  check (end_time > start_time)
);
create index on public.teacher_availability (teacher_id);

create table public.teacher_preferences (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  teacher_id  uuid not null references public.teachers(id) on delete cascade,
  kind        text not null check (kind in (
                'avoid_day','avoid_first_period','avoid_last_period',
                'prefer_compact','prefer_day_off','avoid_period')),
  value       jsonb not null default '{}'::jsonb,   -- {"weekday":3} أو {"period_no":7}
  weight      smallint not null default 10 check (weight between 0 and 100),
  created_at  timestamptz not null default now()
);
create index on public.teacher_preferences (teacher_id);

-- ---------------------------------------------------------------------
-- قواعد الجدولة (إلزامية/تفضيلية) — الأوزان قابلة للتعديل من الواجهة
-- ---------------------------------------------------------------------
create table public.scheduling_rules (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  academic_year_id  uuid not null references public.academic_years(id) on delete cascade,
  code              text not null,
  name              text not null,
  description       text,
  is_hard           boolean not null,
  is_enabled        boolean not null default true,
  weight            smallint not null default 10 check (weight between 0 and 1000),
  params            jsonb not null default '{}'::jsonb,
  unique (academic_year_id, code)
);

-- ---------------------------------------------------------------------
-- المناوبات
-- ---------------------------------------------------------------------
create table public.duty_locations (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  stage_id    uuid not null references public.stages(id) on delete cascade,
  group_name  text not null,       -- الساحة الداخلية / المقصف / الملعب الخارجي
  name        text not null,       -- بوابة الساحة / جناح أول ...
  sort_order  smallint not null default 0,
  is_active   boolean not null default true,
  unique (stage_id, group_name, name)
);

create table public.duty_periods (
  id                          uuid primary key default gen_random_uuid(),
  school_id                   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  stage_id                    uuid not null references public.stages(id) on delete cascade,
  kind                        text not null check (kind in ('start_of_day','break','end_of_day','other')),
  name                        text not null,       -- مناوبة بداية الدوام
  start_time                  time not null,
  end_time                    time not null,
  report_minutes_before       smallint not null default 0,  -- الحضور قبل البداية بـ N دقيقة
  sort_order                  smallint not null default 0,
  check (end_time > start_time),
  unique (stage_id, name)
);

create table public.duty_requirements (
  id                         uuid primary key default gen_random_uuid(),
  school_id                  uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  duty_location_id           uuid not null references public.duty_locations(id) on delete cascade,
  duty_period_id             uuid not null references public.duty_periods(id) on delete cascade,
  weekdays                   smallint[] not null default '{0,1,2,3,4}',
  frequency                  text not null default 'daily' check (frequency in ('daily','weekly')),
  teachers_needed            smallint not null default 1 check (teachers_needed between 1 and 10),
  -- المناوب يجب أن يكون متفرغًا في الحصة السابقة/اللاحقة (أرقام حصص المرحلة)
  require_free_period_before smallint,
  require_free_period_after  smallint,
  eligible_teacher_ids       uuid[] not null default '{}',   -- فارغة = الجميع
  excluded_teacher_ids       uuid[] not null default '{}',
  unique (duty_location_id, duty_period_id)
);

-- ورقة المناوبات المطبوعة: المشرفون والتعليمات لكل مرحلة وفصل دراسي
create table public.duty_sheets (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  stage_id          uuid not null references public.stages(id) on delete cascade,
  academic_term_id  uuid references public.academic_terms(id) on delete set null,
  title             text not null,
  supervisors       text,
  instructions      text[] not null default '{}',
  unique (stage_id, academic_term_id)
);

-- updated_at
create trigger t_touch before update on public.stages                     for each row execute function app.touch_updated_at();
create trigger t_touch before update on public.teachers                   for each row execute function app.touch_updated_at();
create trigger t_touch before update on public.subjects                   for each row execute function app.touch_updated_at();
create trigger t_touch before update on public.classrooms                 for each row execute function app.touch_updated_at();
create trigger t_touch before update on public.class_subject_requirements for each row execute function app.touch_updated_at();
