-- =====================================================================
-- 0004: دوال التحقق والإحصاءات (مصدر الحقيقة في قاعدة البيانات)
-- =====================================================================

-- ---------------------------------------------------------------------
-- خانات الحصص بأوقاتها الفعلية لكل ملف توقيت ويوم
-- (صف اليوم المحدد يتقدم على صف «جميع الأيام» لنفس رقم الحصة)
-- ---------------------------------------------------------------------
create or replace view public.v_lesson_slots with (security_invoker = true) as
with days as (
  select sd.stage_id, sd.weekday
  from public.stage_days sd where sd.is_active
),
expanded as (
  select tp.stage_id, tp.id as timing_profile_id, tp.name as profile_name, tp.is_default,
         d.weekday, p.period_no, p.start_time, p.end_time, p.seq,
         row_number() over (partition by tp.id, d.weekday, p.period_no
                            order by (p.weekday is null)) as rn
  from public.timing_profiles tp
  join days d on d.stage_id = tp.stage_id
  join public.periods p on p.timing_profile_id = tp.id
                       and (p.weekday is null or p.weekday = d.weekday)
  where tp.is_active and p.kind = 'lesson'
)
select stage_id, timing_profile_id, profile_name, is_default, weekday, period_no, seq, start_time, end_time
from expanded where rn = 1;

-- أزواج ملفات التوقيت التي يجب فحصها معًا:
-- نفس الاسم (الشتوي مع الشتوي)، أو كل الأزواج إن لم يوجد اسم مطابق في المرحلة الأخرى
create or replace function app.profile_pairs()
returns table (p1 uuid, p2 uuid)
language sql stable as $$
  select a.id, b.id
  from public.timing_profiles a
  join public.timing_profiles b on a.is_active and b.is_active
  where a.stage_id = b.stage_id and a.id = b.id
     or a.stage_id <> b.stage_id and (
          a.name = b.name
          or not exists (select 1 from public.timing_profiles x
                          where x.stage_id = b.stage_id and x.is_active and x.name = a.name)
             and not exists (select 1 from public.timing_profiles y
                          where y.stage_id = a.stage_id and y.is_active and y.name = b.name))
$$;

-- الحصص بأوقاتها لإصدار معين
create or replace function app.version_entry_times(p_version uuid)
returns table (entry_id uuid, teacher_id uuid, room_id uuid, classroom_id uuid, stage_id uuid,
               timing_profile_id uuid, weekday smallint, period_no smallint,
               start_time time, end_time time, is_override boolean)
language sql stable as $$
  select e.id, e.teacher_id, e.room_id, e.classroom_id, c.stage_id,
         s.timing_profile_id, e.weekday, e.period_no, s.start_time, s.end_time, e.is_override
  from public.schedule_entries e
  join public.classrooms c on c.id = e.classroom_id
  left join public.v_lesson_slots s
         on s.stage_id = c.stage_id and s.weekday = e.weekday and s.period_no = e.period_no
  where e.version_id = p_version
$$;

-- ---------------------------------------------------------------------
-- جميع مخالفات القيود الإلزامية في إصدار
-- ---------------------------------------------------------------------
create or replace function app.version_conflicts(p_version uuid)
returns table (code text, message text, teacher_id uuid, classroom_id uuid, room_id uuid,
               entry_ids uuid[], overridden boolean)
language sql stable security definer set search_path = public as $$
with et as (select * from app.version_entry_times(p_version)),
pairs as (select * from app.profile_pairs()),
stage_tr as (select id, transition_minutes from public.stages)
-- 1) تعارض المعلم زمنيًا (داخل المرحلة وعبر المراحل) مع مراعاة وقت الانتقال
select distinct 'teacher_overlap',
       'المعلم مكلف بحصتين متداخلتين زمنيًا',
       a.teacher_id, null::uuid, null::uuid,
       array[least(a.entry_id, b.entry_id), greatest(a.entry_id, b.entry_id)],
       (a.is_override or b.is_override)
from et a
join et b on a.teacher_id = b.teacher_id and a.entry_id < b.entry_id and a.weekday = b.weekday
join pairs pp on pp.p1 = a.timing_profile_id and pp.p2 = b.timing_profile_id
left join stage_tr ta on ta.id = a.stage_id
left join stage_tr tb on tb.id = b.stage_id
where a.teacher_id is not null
  and a.start_time < b.end_time + make_interval(mins => case when a.stage_id <> b.stage_id then greatest(ta.transition_minutes, tb.transition_minutes) else 0 end)
  and b.start_time < a.end_time + make_interval(mins => case when a.stage_id <> b.stage_id then greatest(ta.transition_minutes, tb.transition_minutes) else 0 end)

union all
-- 2) تعارض الغرفة
select distinct 'room_overlap', 'الغرفة مستخدمة لحصتين متداخلتين زمنيًا',
       null::uuid, null::uuid, a.room_id,
       array[least(a.entry_id, b.entry_id), greatest(a.entry_id, b.entry_id)],
       (a.is_override or b.is_override)
from et a
join et b on a.room_id = b.room_id and a.entry_id < b.entry_id and a.weekday = b.weekday
join pairs pp on pp.p1 = a.timing_profile_id and pp.p2 = b.timing_profile_id
where a.room_id is not null and a.start_time < b.end_time and b.start_time < a.end_time

union all
-- 3) حصة في خانة ليست حصة دراسية (فسحة/صلاة/يوم غير دراسي)
select 'not_a_lesson_slot', 'الحصة موضوعة خارج أوقات الحصص الدراسية',
       e.teacher_id, e.classroom_id, null::uuid, array[e.id], e.is_override
from public.schedule_entries e
join public.classrooms c on c.id = e.classroom_id
where e.version_id = p_version
  and not exists (select 1 from public.v_lesson_slots s
                   where s.stage_id = c.stage_id and s.weekday = e.weekday and s.period_no = e.period_no)

union all
-- 4) المعلم غير مؤهل للمادة
select 'teacher_not_qualified', 'المعلم غير مؤهل لتدريس المادة',
       e.teacher_id, e.classroom_id, null::uuid, array[e.id], e.is_override
from public.schedule_entries e
where e.version_id = p_version and e.teacher_id is not null
  and not exists (select 1 from public.teacher_subjects ts
                   where ts.teacher_id = e.teacher_id and ts.subject_id = e.subject_id)

union all
-- 5) المعلم غير متاح (قيد إلزامي)
select distinct 'teacher_unavailable', 'الحصة في وقت عدم توفر المعلم',
       a.teacher_id, a.classroom_id, null::uuid, array[a.entry_id], a.is_override
from et a
join public.teacher_availability av on av.teacher_id = a.teacher_id and av.is_hard
     and av.weekday = a.weekday and av.start_time < a.end_time and a.start_time < av.end_time

union all
-- 6) عدد حصص المادة في الفصل يتجاوز المطلوب
select 'subject_over_quota', 'عدد حصص المادة في الفصل يتجاوز المطلوب',
       null::uuid, e.classroom_id, null::uuid, array_agg(e.id), bool_or(e.is_override)
from public.schedule_entries e
left join public.class_subject_requirements r
       on r.classroom_id = e.classroom_id and r.subject_id = e.subject_id
where e.version_id = p_version
group by e.classroom_id, e.subject_id, r.weekly_periods
having count(*) > coalesce(r.weekly_periods, 0)

union all
-- 7) تجاوز النصاب دون موافقة إدارية
select 'teacher_over_load', 'حصص المعلم تتجاوز النصاب المعتمد',
       e.teacher_id, null::uuid, null::uuid, array_agg(e.id), bool_or(e.is_override)
from public.schedule_entries e
join public.teachers t on t.id = e.teacher_id
where e.version_id = p_version and not t.allow_overload
group by e.teacher_id, t.weekly_load_max
having count(*) > t.weekly_load_max

union all
-- 8) مناوبة تتعارض مع حصة للمعلم نفسه
select distinct 'duty_lesson_overlap', 'المناوبة تتعارض مع حصة للمعلم',
       d.teacher_id, a.classroom_id, null::uuid, array[a.entry_id], (a.is_override or d.is_override)
from public.duty_assignments d
join public.duty_requirements r on r.id = d.duty_requirement_id
join public.duty_periods dp on dp.id = r.duty_period_id
join et a on a.teacher_id = d.teacher_id and a.weekday = d.weekday
where d.version_id = p_version
  and (dp.start_time - make_interval(mins => dp.report_minutes_before)) < a.end_time
  and a.start_time < dp.end_time

union all
-- 9) مناوبتان متداخلتان للمعلم نفسه
select distinct 'duty_overlap', 'المعلم مكلف بمناوبتين في الوقت نفسه',
       d1.teacher_id, null::uuid, null::uuid, array[]::uuid[], (d1.is_override or d2.is_override)
from public.duty_assignments d1
join public.duty_assignments d2 on d2.version_id = d1.version_id and d2.teacher_id = d1.teacher_id
     and d2.weekday = d1.weekday and d1.id < d2.id
join public.duty_requirements r1 on r1.id = d1.duty_requirement_id
join public.duty_requirements r2 on r2.id = d2.duty_requirement_id
join public.duty_periods p1 on p1.id = r1.duty_period_id
join public.duty_periods p2 on p2.id = r2.duty_period_id
where d1.version_id = p_version and p1.start_time < p2.end_time and p2.start_time < p1.end_time

union all
-- 10) المناوب غير متفرغ في الحصة السابقة/اللاحقة المطلوبة
select distinct 'duty_adjacent_busy', 'مناوب الفسحة غير متفرغ في الحصة المجاورة للفسحة',
       d.teacher_id, e.classroom_id, null::uuid, array[e.id], (e.is_override or d.is_override)
from public.duty_assignments d
join public.duty_requirements r on r.id = d.duty_requirement_id
join public.duty_locations dl on dl.id = r.duty_location_id
join public.schedule_entries e on e.version_id = d.version_id and e.teacher_id = d.teacher_id
     and e.weekday = d.weekday
join public.classrooms c on c.id = e.classroom_id and c.stage_id = dl.stage_id
where d.version_id = p_version
  and e.period_no in (r.require_free_period_before, r.require_free_period_after)
$$;

-- ---------------------------------------------------------------------
-- تغطية الاحتياج والأنصبة
-- ---------------------------------------------------------------------
create or replace view public.v_teacher_loads with (security_invoker = true) as
select t.id as teacher_id, t.school_id, t.full_name, t.weekly_load_target, t.weekly_load_max,
       coalesce(sum(r.weekly_periods), 0)::int as assigned_periods,
       (coalesce(sum(r.weekly_periods), 0) - t.weekly_load_target)::int as diff_from_target,
       count(distinct c.stage_id)::int as stage_count,
       array_remove(array_agg(distinct c.stage_id), null) as stage_ids
from public.teachers t
left join public.class_subject_requirements r on r.teacher_id = t.id
left join public.classrooms c on c.id = r.classroom_id
where t.is_active
group by t.id;

create or replace view public.v_classroom_load with (security_invoker = true) as
select c.id as classroom_id, c.school_id, c.stage_id, c.name,
       coalesce(sum(r.weekly_periods), 0)::int as required_periods,
       coalesce(sum(r.weekly_periods) filter (where r.teacher_id is null), 0)::int as unassigned_periods,
       (select count(*) from public.v_lesson_slots s
         where s.stage_id = c.stage_id and s.is_default)::int as available_slots
from public.classrooms c
left join public.class_subject_requirements r on r.classroom_id = c.id
group by c.id;

-- ---------------------------------------------------------------------
-- إحصاءات لوحة التحكم
-- ---------------------------------------------------------------------
create or replace function app.dashboard_stats(p_year uuid)
returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  v jsonb;
  v_last_run record;
  v_version uuid;
  v_conflicts int := 0;
  v_checks int := 0; v_ok int := 0;
begin
  select * into v_last_run from public.schedule_runs
   where academic_year_id = p_year order by created_at desc limit 1;

  select id into v_version from public.schedule_versions
   where academic_year_id = p_year
   order by (status = 'approved') desc, created_at desc limit 1;

  if v_version is not null then
    select count(*) into v_conflicts from app.version_conflicts(v_version) where not overridden;
  end if;

  -- نسبة اكتمال الإعداد: مجموعة فحوص بسيطة
  v_checks := 8;
  v_ok := (select count(*) from (values
      ((select count(*) from public.stages where academic_year_id = p_year) > 0),
      ((select count(*) from public.v_lesson_slots s join public.stages st on st.id = s.stage_id
         where st.academic_year_id = p_year) > 0),
      ((select count(*) from public.teachers where is_active) > 0),
      ((select count(*) from public.subjects su join public.stages st on st.id = su.stage_id
         where st.academic_year_id = p_year) > 0),
      ((select count(*) from public.classrooms c join public.stages st on st.id = c.stage_id
         where st.academic_year_id = p_year) > 0),
      ((select count(*) from public.class_subject_requirements) > 0),
      (not exists (select 1 from public.class_subject_requirements where teacher_id is null and lock_teacher)),
      ((select count(*) from public.duty_requirements) > 0)
    ) as x(ok) where ok);

  select jsonb_build_object(
    'teachers',  (select count(*) from public.teachers where is_active),
    'shared_teachers', (select count(*) from (select teacher_id from public.teacher_stage_assignments
                          group by teacher_id having count(*) > 1) s),
    'classrooms', (select count(*) from public.classrooms c join public.stages st on st.id = c.stage_id
                    where st.academic_year_id = p_year),
    'subjects',  (select count(*) from public.subjects su join public.stages st on st.id = su.stage_id
                    where st.academic_year_id = p_year),
    'stages',    (select count(*) from public.stages where academic_year_id = p_year and is_active),
    'weekly_periods', (select coalesce(sum(r.weekly_periods), 0) from public.class_subject_requirements r
                        join public.classrooms c on c.id = r.classroom_id
                        join public.stages st on st.id = c.stage_id where st.academic_year_id = p_year),
    'unassigned_periods', (select coalesce(sum(r.weekly_periods), 0) from public.class_subject_requirements r
                        join public.classrooms c on c.id = r.classroom_id
                        join public.stages st on st.id = c.stage_id
                        where st.academic_year_id = p_year and r.teacher_id is null),
    'duty_slots_per_week', (select coalesce(sum(r.teachers_needed * cardinality(r.weekdays)), 0)
                        from public.duty_requirements r
                        join public.duty_locations dl on dl.id = r.duty_location_id
                        join public.stages st on st.id = dl.stage_id where st.academic_year_id = p_year),
    'last_run', case when v_last_run.id is null then null else jsonb_build_object(
                  'id', v_last_run.id, 'status', v_last_run.status,
                  'created_at', v_last_run.created_at, 'fairness_score', v_last_run.fairness_score) end,
    'current_version_id', v_version,
    'conflicts', v_conflicts,
    'unmet_soft_constraints', (select count(*) from public.schedule_issues
                                where version_id = v_version and severity = 'soft'),
    'setup_completion', round(100.0 * v_ok / v_checks)
  ) into v;
  return v;
end $$;

grant execute on all functions in schema app to anon, authenticated, service_role;

-- مُشغّل الاعتماد (يعتمد على version_conflicts المعرّفة أعلاه)
create trigger t_guard_version_status before update on public.schedule_versions
  for each row execute function app.guard_version_status();
