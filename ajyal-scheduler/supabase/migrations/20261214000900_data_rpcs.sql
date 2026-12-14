-- =====================================================================
-- 0009: عمليات ذرّية للواجهات (تُنفذ كاملة أو لا تُنفذ)
-- =====================================================================

-- استبدال فترات ملف توقيت (جميع الأيام) دفعة واحدة
create or replace function public.replace_periods(p_profile uuid, p_rows jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  delete from public.periods where timing_profile_id = p_profile and weekday is null;
  insert into public.periods (timing_profile_id, weekday, seq, kind, period_no, label, start_time, end_time)
  select p_profile, null, (r->>'seq')::smallint, r->>'kind', nullif(r->>'period_no','')::smallint,
         r->>'label', (r->>'start_time')::time, (r->>'end_time')::time
  from jsonb_array_elements(p_rows) r;
  get diagnostics n = row_count;
  return n;
end $$;

-- حفظ معلم مع مراحله ومواده
create or replace function public.save_teacher(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := nullif(p->>'id','')::uuid;
begin
  if v_id is null then
    insert into public.teachers (employee_code, full_name, short_name, specialization, weekly_load_target,
      weekly_load_max, daily_max, daily_min, workdays, can_do_duty, max_duties_per_week,
      duty_stage_override_id, allow_overload, notes, is_active)
    values (p->>'employee_code', p->>'full_name', nullif(p->>'short_name',''), nullif(p->>'specialization',''),
      (p->>'weekly_load_target')::smallint, (p->>'weekly_load_max')::smallint, (p->>'daily_max')::smallint,
      (p->>'daily_min')::smallint, array(select jsonb_array_elements_text(p->'workdays'))::smallint[],
      (p->>'can_do_duty')::boolean, (p->>'max_duties_per_week')::smallint,
      nullif(p->>'duty_stage_override_id','')::uuid, (p->>'allow_overload')::boolean,
      nullif(p->>'notes',''), (p->>'is_active')::boolean)
    returning id into v_id;
  else
    update public.teachers set employee_code = p->>'employee_code', full_name = p->>'full_name',
      short_name = nullif(p->>'short_name',''), specialization = nullif(p->>'specialization',''),
      weekly_load_target = (p->>'weekly_load_target')::smallint, weekly_load_max = (p->>'weekly_load_max')::smallint,
      daily_max = (p->>'daily_max')::smallint, daily_min = (p->>'daily_min')::smallint,
      workdays = array(select jsonb_array_elements_text(p->'workdays'))::smallint[],
      can_do_duty = (p->>'can_do_duty')::boolean, max_duties_per_week = (p->>'max_duties_per_week')::smallint,
      duty_stage_override_id = nullif(p->>'duty_stage_override_id','')::uuid,
      allow_overload = (p->>'allow_overload')::boolean, notes = nullif(p->>'notes',''),
      is_active = (p->>'is_active')::boolean
    where id = v_id;
  end if;

  -- المراحل
  delete from public.teacher_stage_assignments
   where teacher_id = v_id and stage_id not in (select (jsonb_array_elements_text(p->'stage_ids'))::uuid);
  insert into public.teacher_stage_assignments (teacher_id, stage_id)
  select v_id, s::uuid from jsonb_array_elements_text(p->'stage_ids') s
  on conflict (teacher_id, stage_id) do nothing;

  -- المواد (فقط مواد المراحل المختارة)
  delete from public.teacher_subjects
   where teacher_id = v_id and subject_id not in (select (jsonb_array_elements_text(p->'subject_ids'))::uuid);
  insert into public.teacher_subjects (teacher_id, subject_id)
  select v_id, s.id from public.subjects s
  where s.id in (select (jsonb_array_elements_text(p->'subject_ids'))::uuid)
    and s.stage_id in (select (jsonb_array_elements_text(p->'stage_ids'))::uuid)
  on conflict (teacher_id, subject_id) do nothing;

  -- إسنادات لم تعد صالحة (مادة أُزيلت أو مرحلة أُزيلت) تُفك ولا تُحذف
  update public.class_subject_requirements r set teacher_id = null
   where r.teacher_id = v_id
     and not exists (select 1 from public.teacher_subjects ts where ts.teacher_id = v_id and ts.subject_id = r.subject_id);
  return v_id;
end $$;

-- تطبيق الحصص الافتراضية للمواد على فصل (أو كل فصول المرحلة) دون المساس بالإسناد الحالي
create or replace function public.apply_default_requirements(p_stage uuid, p_classroom uuid default null) returns int
language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  insert into public.class_subject_requirements (classroom_id, subject_id, weekly_periods, double_periods)
  select c.id, s.id, s.default_weekly_periods, s.double_periods_per_week
  from public.classrooms c join public.subjects s on s.stage_id = c.stage_id
  where c.stage_id = p_stage and (p_classroom is null or c.id = p_classroom) and s.default_weekly_periods > 0
  on conflict (classroom_id, subject_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on function public.replace_periods(uuid, jsonb), public.save_teacher(jsonb),
  public.apply_default_requirements(uuid, uuid) to authenticated;
revoke execute on function public.replace_periods(uuid, jsonb), public.save_teacher(jsonb),
  public.apply_default_requirements(uuid, uuid) from anon, public;
