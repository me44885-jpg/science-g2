-- =====================================================================
-- الأعوام الدراسية: إنشاء عام جديد (فارغ بالقواعد الافتراضية، أو بنسخ هيكل عام سابق) وتعيين العام الحالي
-- يلزم للتشغيل الفعلي: بعد حذف البيانات التجريبية، ولبداية كل عام دراسي.
-- المعلمون على مستوى المدرسة فلا يُنسخون؛ تُنقل روابطهم بالمراحل والمواد إلى العام الجديد.
-- =====================================================================

-- القواعد الافتراضية للجدولة (المصدر الوحيد لها عند إنشاء عام جديد)
create or replace function app.default_rules(p_year uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.scheduling_rules (school_id, academic_year_id, code, name, is_hard, is_enabled, weight, params)
  select y.school_id, y.id, r.code, r.name, r.is_hard, r.is_enabled, r.weight, r.params
  from public.academic_years y,
  (values
    ('teacher_no_overlap', 'عدم وجود المعلم في حصتين في الوقت نفسه', true, true, 0, '{}'::jsonb),
    ('class_no_overlap', 'عدم وجود الفصل في حصتين في الوقت نفسه', true, true, 0, '{}'),
    ('teacher_qualified', 'إسناد المادة لمعلم مؤهل فقط', true, true, 0, '{}'),
    ('teacher_max_load', 'عدم تجاوز النصاب المعتمد', true, true, 0, '{}'),
    ('teacher_availability', 'احترام أوقات عدم التوفر', true, true, 0, '{}'),
    ('double_periods', 'الحصص المتصلة في حصتين متجاورتين دون فاصل', true, true, 0, '{}'),
    ('teacher_daily_max', 'الحد الأعلى للحصص اليومية', true, true, 0, '{}'),
    ('duty_no_overlap', 'عدم تعارض المناوبة مع حصة أو مناوبة أخرى', true, true, 0, '{}'),
    ('duty_requires_free_adjacent', 'مناوب الفسحة متفرغ في الحصة السابقة واللاحقة', true, true, 0, '{}'),
    ('subject_max_per_day', 'الحد الأعلى لحصص المادة في اليوم للفصل', true, true, 0, '{}'),
    ('room_no_overlap', 'عدم استخدام الغرفة لحصتين في الوقت نفسه', true, true, 0, '{}'),
    ('avoid_three_consecutive', 'تجنب ثلاث حصص متتالية للمعلم', false, true, 30, '{"max_consecutive": 2}'),
    ('minimize_gaps', 'تقليل الفجوات بين حصص المعلم', false, true, 8, '{}'),
    ('balance_week', 'توزيع حصص المعلم بتوازن على الأسبوع', false, true, 10, '{}'),
    ('fair_last_periods', 'توزيع الحصص الأخيرة بعدالة', false, true, 15, '{}'),
    ('fair_duties', 'توزيع المناوبات بعدالة', false, true, 20, '{}'),
    ('avoid_heavy_day', 'تجنب تكدس الحصص في يوم واحد', false, true, 10, '{"heavy_threshold": 6}'),
    ('spread_subject', 'تجنب تقارب حصص المادة في أيام متتالية', false, true, 3, '{}'),
    ('teacher_preferences', 'مراعاة تفضيلات المعلمين', false, true, 1, '{}'),
    ('minimize_stage_switch', 'تقليل تنقل المعلم بين المراحل في اليوم', false, true, 6, '{}'),
    ('avoid_lesson_duty_lesson', 'تجنب حصة ثم مناوبة ثم حصة', false, true, 4, '{}'),
    ('vary_subject_periods', 'تنويع أوقات المادة خلال الأسبوع (بداية اليوم ووسطه وآخره)', false, true, 6, '{}'),
    ('homeroom_early', 'حصص معلم الفصل في بداية اليوم (الأولية)', false, false, 2, '{}')
  ) as r(code, name, is_hard, is_enabled, weight, params)
  where y.id = p_year
  on conflict (academic_year_id, code) do nothing;
$$;

-- ينشئ عامًا دراسيًا. p_copy_from: عام يُنسخ هيكله (المراحل والأيام والتوقيت والمواد والفصول والأنصبة
-- والقواعد والمناوبات وروابط المعلمين)؛ دونه يُنشأ عام فارغ بالقواعد الافتراضية.
create or replace function public.create_academic_year(
  p_name text, p_starts date, p_ends date, p_copy_from uuid default null, p_make_current boolean default true
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_school uuid := app.current_school_id();
  v_year uuid;
  v_src public.academic_years;
begin
  if auth.uid() is not null and not app.has_role('admin') then
    raise exception 'إنشاء عام دراسي للمدير فقط' using errcode = '42501';
  end if;
  if v_school is null then v_school := app.default_school_id(); end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'اسم العام مطلوب' using errcode = '22023'; end if;
  if p_ends <= p_starts then raise exception 'تاريخ النهاية يجب أن يكون بعد البداية' using errcode = '22023'; end if;
  if exists (select 1 from public.academic_years where school_id = v_school and name = trim(p_name)) then
    raise exception 'يوجد عام دراسي بهذا الاسم' using errcode = '23505';
  end if;
  if p_copy_from is not null then
    select * into v_src from public.academic_years where id = p_copy_from and school_id = v_school;
    if not found then raise exception 'العام المصدر غير موجود' using errcode = '22023'; end if;
  end if;

  if p_make_current then
    update public.academic_years set is_current = false where school_id = v_school and is_current;
  end if;
  insert into public.academic_years (school_id, name, starts_on, ends_on, is_current, is_demo)
  values (v_school, trim(p_name), p_starts, p_ends, p_make_current, false) returning id into v_year;

  if p_copy_from is null then
    perform app.default_rules(v_year);
    return v_year;
  end if;

  -- خريطة المعرفات القديمة → الجديدة لكل ما يُنسخ
  create temp table if not exists _ay_map (old uuid primary key, new uuid not null) on commit drop;
  truncate _ay_map;
  insert into _ay_map select id, gen_random_uuid() from public.stages where academic_year_id = p_copy_from;
  insert into _ay_map select tp.id, gen_random_uuid() from public.timing_profiles tp join _ay_map m on m.old = tp.stage_id;
  insert into _ay_map select s.id, gen_random_uuid() from public.subjects s join _ay_map m on m.old = s.stage_id;
  insert into _ay_map select c.id, gen_random_uuid() from public.classrooms c join _ay_map m on m.old = c.stage_id;
  insert into _ay_map select d.id, gen_random_uuid() from public.duty_periods d join _ay_map m on m.old = d.stage_id;
  insert into _ay_map select d.id, gen_random_uuid() from public.duty_locations d join _ay_map m on m.old = d.stage_id;

  insert into public.stages (id, school_id, academic_year_id, code, name, sort_order, color, transition_minutes, is_active)
  select m.new, s.school_id, v_year, s.code, s.name, s.sort_order, s.color, s.transition_minutes, s.is_active
  from public.stages s join _ay_map m on m.old = s.id;
  insert into public.stage_days (school_id, stage_id, weekday, is_active)
  select d.school_id, m.new, d.weekday, d.is_active from public.stage_days d join _ay_map m on m.old = d.stage_id;
  insert into public.timing_profiles (id, school_id, stage_id, name, valid_from, valid_to, is_default, is_active)
  select mt.new, t.school_id, ms.new, t.name, null, null, t.is_default, t.is_active
  from public.timing_profiles t join _ay_map mt on mt.old = t.id join _ay_map ms on ms.old = t.stage_id;
  insert into public.periods (school_id, timing_profile_id, weekday, seq, kind, period_no, label, start_time, end_time)
  select p.school_id, m.new, p.weekday, p.seq, p.kind, p.period_no, p.label, p.start_time, p.end_time
  from public.periods p join _ay_map m on m.old = p.timing_profile_id;
  insert into public.subjects (id, school_id, stage_id, code, name, specialization, color, display_tag, default_weekly_periods,
                               double_periods_per_week, allow_last_period, max_per_day, required_room_type, notes)
  select mj.new, s.school_id, ms.new, s.code, s.name, s.specialization, s.color, s.display_tag, s.default_weekly_periods,
         s.double_periods_per_week, s.allow_last_period, s.max_per_day, s.required_room_type, s.notes
  from public.subjects s join _ay_map mj on mj.old = s.id join _ay_map ms on ms.old = s.stage_id;
  -- روابط المعلمين الحقيقيين بالمراحل والمواد في العام الجديد
  insert into public.teacher_stage_assignments (school_id, teacher_id, stage_id)
  select a.school_id, a.teacher_id, m.new from public.teacher_stage_assignments a
  join _ay_map m on m.old = a.stage_id join public.teachers t on t.id = a.teacher_id and not t.is_demo
  on conflict do nothing;
  insert into public.teacher_subjects (school_id, teacher_id, subject_id, priority)
  select a.school_id, a.teacher_id, m.new, a.priority from public.teacher_subjects a
  join _ay_map m on m.old = a.subject_id join public.teachers t on t.id = a.teacher_id and not t.is_demo
  on conflict do nothing;

  -- رائد الفصل والمعلم المسند يبقيان إن كان المعلم حقيقيًا (غير تجريبي)
  insert into public.classrooms (id, school_id, stage_id, grade, section, code, name, student_count, homeroom_teacher_id, print_notes, sort_order)
  select mc.new, c.school_id, ms.new, c.grade, c.section, c.code, c.name, c.student_count,
         (select t.id from public.teachers t where t.id = c.homeroom_teacher_id and not t.is_demo), c.print_notes, c.sort_order
  from public.classrooms c join _ay_map mc on mc.old = c.id join _ay_map ms on ms.old = c.stage_id;
  insert into public.class_subject_requirements (school_id, classroom_id, subject_id, weekly_periods, double_periods, teacher_id, lock_teacher)
  select r.school_id, mc.new, mj.new, r.weekly_periods, r.double_periods, t.id, r.lock_teacher and t.id is not null
  from public.class_subject_requirements r
  join _ay_map mc on mc.old = r.classroom_id join _ay_map mj on mj.old = r.subject_id
  left join public.teachers t on t.id = r.teacher_id and not t.is_demo;
  insert into public.scheduling_rules (school_id, academic_year_id, code, name, description, is_hard, is_enabled, weight, params)
  select school_id, v_year, code, name, description, is_hard, is_enabled, weight, params
  from public.scheduling_rules where academic_year_id = p_copy_from;
  perform app.default_rules(v_year);  -- قواعد أضيفت بعد إنشاء العام المصدر

  insert into public.duty_periods (id, school_id, stage_id, kind, name, start_time, end_time, report_minutes_before, sort_order)
  select md.new, d.school_id, ms.new, d.kind, d.name, d.start_time, d.end_time, d.report_minutes_before, d.sort_order
  from public.duty_periods d join _ay_map md on md.old = d.id join _ay_map ms on ms.old = d.stage_id;
  insert into public.duty_locations (id, school_id, stage_id, group_name, name, sort_order, is_active)
  select ml.new, d.school_id, ms.new, d.group_name, d.name, d.sort_order, d.is_active
  from public.duty_locations d join _ay_map ml on ml.old = d.id join _ay_map ms on ms.old = d.stage_id;
  insert into public.duty_requirements (school_id, duty_location_id, duty_period_id, weekdays, frequency, teachers_needed,
                                        require_free_period_before, require_free_period_after, eligible_teacher_ids, excluded_teacher_ids)
  select r.school_id, ml.new, mp.new, r.weekdays, r.frequency, r.teachers_needed, r.require_free_period_before, r.require_free_period_after,
         array(select x from unnest(r.eligible_teacher_ids) x join public.teachers t on t.id = x and not t.is_demo),
         array(select x from unnest(r.excluded_teacher_ids) x join public.teachers t on t.id = x and not t.is_demo)
  from public.duty_requirements r join _ay_map ml on ml.old = r.duty_location_id join _ay_map mp on mp.old = r.duty_period_id;
  insert into public.duty_sheets (school_id, stage_id, academic_term_id, title, supervisors, instructions)
  select d.school_id, ms.new, null, d.title, d.supervisors, d.instructions
  from public.duty_sheets d join _ay_map ms on ms.old = d.stage_id
  where d.id in (select distinct on (stage_id) id from public.duty_sheets order by stage_id, academic_term_id nulls first);

  -- الغرف على مستوى المدرسة: تُربط بمراحل العام الجديد، وما نُسخ من عام تجريبي يصير حقيقيًا فلا يُحذف معه
  update public.rooms r set stage_ids = r.stage_ids || array(select m.new from _ay_map m where m.old = any(r.stage_ids)),
         is_demo = case when v_src.is_demo then false else r.is_demo end
  where r.school_id = v_school and r.stage_ids && array(select old from _ay_map);
  return v_year;
end $$;

create or replace function public.set_current_year(p_year uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.has_role('admin') then
    raise exception 'تعيين العام الحالي للمدير فقط' using errcode = '42501';
  end if;
  if not exists (select 1 from public.academic_years where id = p_year and school_id = app.current_school_id()) then
    raise exception 'العام غير موجود' using errcode = '22023';
  end if;
  update public.academic_years set is_current = false where school_id = app.current_school_id() and is_current and id <> p_year;
  update public.academic_years set is_current = true where id = p_year;
end $$;

revoke execute on function public.create_academic_year(text, date, date, uuid, boolean), public.set_current_year(uuid),
  app.default_rules(uuid) from public, anon;
grant execute on function public.create_academic_year(text, date, date, uuid, boolean), public.set_current_year(uuid)
  to authenticated, service_role;
grant execute on function app.default_rules(uuid) to service_role;
