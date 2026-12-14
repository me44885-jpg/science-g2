-- =====================================================================
-- استيراد البيانات من Excel: دالة واحدة ذرّية (كل شيء أو لا شيء)
-- لا تحذف أي بيانات. الخلية الفارغة في التحديث = إبقاء القيمة الحالية.
-- المدخل: {"subjects":[...], "teachers":[...], "classrooms":[...], "requirements":[...]}
-- المراجع بالمفاتيح الطبيعية: stage_id، رمز المادة، الرقم التعريفي، رمز الفصل
-- =====================================================================
alter table public.audit_logs drop constraint if exists audit_logs_action_check;
alter table public.audit_logs add constraint audit_logs_action_check check (action in ('INSERT','UPDATE','DELETE','IMPORT'));

-- سجل ملخّص لعملية الاستيراد (إضافةً إلى سجلات الصفوف التي تكتبها المشغّلات)
create or replace function app.log_import(stats jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.can('data.write') then
    raise exception 'لا تملك صلاحية استيراد البيانات' using errcode = '42501';
  end if;
  insert into public.audit_logs (school_id, table_name, action, new_data, actor)
  values (app.current_school_id(), 'excel_import', 'IMPORT', stats, auth.uid());
end $$;
revoke execute on function app.log_import(jsonb) from public, anon;
grant execute on function app.log_import(jsonb) to authenticated;

create or replace function public.import_data(p jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  r jsonb; v_id uuid; v_stage uuid; s text;
  n_new int := 0; n_upd int := 0;
  stats jsonb := '{}'::jsonb;
begin
  if not app.can('data.write') then
    raise exception 'لا تملك صلاحية استيراد البيانات' using errcode = '42501';
  end if;

  -- 1) المواد
  n_new := 0; n_upd := 0;
  for r in select * from jsonb_array_elements(coalesce(p->'subjects','[]')) loop
    select id into v_id from subjects where stage_id = (r->>'stage_id')::uuid and code = r->>'code';
    if v_id is null then
      insert into subjects (stage_id, code, name, specialization, color, display_tag, default_weekly_periods,
        double_periods_per_week, max_per_day, allow_last_period, required_room_type)
      values ((r->>'stage_id')::uuid, r->>'code', r->>'name', r->>'specialization', coalesce(r->>'color', '#2563EB'),
        r->>'display_tag', coalesce((r->>'default_weekly_periods')::smallint, 1), coalesce((r->>'double_periods_per_week')::smallint, 0),
        coalesce((r->>'max_per_day')::smallint, 2), coalesce((r->>'allow_last_period')::boolean, true), r->>'required_room_type');
      n_new := n_new + 1;
    else
      update subjects set name = coalesce(r->>'name', name), specialization = coalesce(r->>'specialization', specialization),
        color = coalesce(r->>'color', color), display_tag = coalesce(r->>'display_tag', display_tag),
        default_weekly_periods = coalesce((r->>'default_weekly_periods')::smallint, default_weekly_periods),
        double_periods_per_week = coalesce((r->>'double_periods_per_week')::smallint, double_periods_per_week),
        max_per_day = coalesce((r->>'max_per_day')::smallint, max_per_day),
        allow_last_period = coalesce((r->>'allow_last_period')::boolean, allow_last_period),
        required_room_type = coalesce(r->>'required_room_type', required_room_type)
      where id = v_id;
      n_upd := n_upd + 1;
    end if;
  end loop;
  stats := stats || jsonb_build_object('subjects', jsonb_build_object('new', n_new, 'updated', n_upd));

  -- 2) المعلمون (+ ربط المراحل والمواد بالإضافة فقط)
  n_new := 0; n_upd := 0;
  for r in select * from jsonb_array_elements(coalesce(p->'teachers','[]')) loop
    select id into v_id from teachers where employee_code = r->>'employee_code';
    if v_id is null then
      insert into teachers (employee_code, full_name, short_name, specialization, weekly_load_target, weekly_load_max,
        daily_max, daily_min, can_do_duty, max_duties_per_week, notes)
      values (r->>'employee_code', r->>'full_name', r->>'short_name', r->>'specialization',
        coalesce((r->>'weekly_load_target')::smallint, 24), coalesce((r->>'weekly_load_max')::smallint, (r->>'weekly_load_target')::smallint, 24),
        coalesce((r->>'daily_max')::smallint, 7), coalesce((r->>'daily_min')::smallint, 0),
        coalesce((r->>'can_do_duty')::boolean, true), coalesce((r->>'max_duties_per_week')::smallint, 3), r->>'notes')
      returning id into v_id;
      n_new := n_new + 1;
    else
      update teachers set full_name = coalesce(r->>'full_name', full_name), short_name = coalesce(r->>'short_name', short_name),
        specialization = coalesce(r->>'specialization', specialization),
        weekly_load_target = coalesce((r->>'weekly_load_target')::smallint, weekly_load_target),
        weekly_load_max = coalesce((r->>'weekly_load_max')::smallint, weekly_load_max),
        daily_max = coalesce((r->>'daily_max')::smallint, daily_max), daily_min = coalesce((r->>'daily_min')::smallint, daily_min),
        can_do_duty = coalesce((r->>'can_do_duty')::boolean, can_do_duty),
        max_duties_per_week = coalesce((r->>'max_duties_per_week')::smallint, max_duties_per_week),
        notes = coalesce(r->>'notes', notes)
      where id = v_id;
      n_upd := n_upd + 1;
    end if;
    insert into teacher_stage_assignments (teacher_id, stage_id)
      select v_id, x::uuid from jsonb_array_elements_text(coalesce(r->'stage_ids','[]')) x
      on conflict (teacher_id, stage_id) do nothing;
    insert into teacher_subjects (teacher_id, subject_id)
      select v_id, sb.id from jsonb_array_elements(coalesce(r->'subjects','[]')) x
      join subjects sb on sb.stage_id = (x->>'stage_id')::uuid and sb.code = x->>'code'
      on conflict (teacher_id, subject_id) do nothing;
  end loop;
  stats := stats || jsonb_build_object('teachers', jsonb_build_object('new', n_new, 'updated', n_upd));

  -- 3) الفصول
  n_new := 0; n_upd := 0;
  for r in select * from jsonb_array_elements(coalesce(p->'classrooms','[]')) loop
    v_stage := (r->>'stage_id')::uuid;
    select id into v_id from classrooms where stage_id = v_stage and code = r->>'code';
    if v_id is null then
      insert into classrooms (stage_id, code, name, grade, section, student_count, homeroom_teacher_id, print_notes, sort_order)
      values (v_stage, r->>'code', r->>'name', (r->>'grade')::smallint, r->>'section', (r->>'student_count')::smallint,
        (select id from teachers where employee_code = r->>'homeroom_code'), r->>'print_notes',
        coalesce((r->>'sort_order')::smallint, 0))
      returning id into v_id;
      n_new := n_new + 1;
    else
      update classrooms set name = coalesce(r->>'name', name), grade = coalesce((r->>'grade')::smallint, grade),
        section = coalesce(r->>'section', section), student_count = coalesce((r->>'student_count')::smallint, student_count),
        homeroom_teacher_id = coalesce((select id from teachers where employee_code = r->>'homeroom_code'), homeroom_teacher_id),
        print_notes = coalesce(r->>'print_notes', print_notes)
      where id = v_id;
      n_upd := n_upd + 1;
    end if;
  end loop;
  stats := stats || jsonb_build_object('classrooms', jsonb_build_object('new', n_new, 'updated', n_upd));

  -- 4) الأنصبة (خطة الفصل والإسناد)
  n_new := 0; n_upd := 0;
  for r in select * from jsonb_array_elements(coalesce(p->'requirements','[]')) loop
    v_stage := (r->>'stage_id')::uuid;
    insert into class_subject_requirements (classroom_id, subject_id, weekly_periods, double_periods, teacher_id)
    select c.id, sb.id, (r->>'weekly_periods')::smallint, coalesce((r->>'double_periods')::smallint, 0),
           (select id from teachers where employee_code = r->>'teacher_code')
    from classrooms c, subjects sb
    where c.stage_id = v_stage and c.code = r->>'classroom_code' and sb.stage_id = v_stage and sb.code = r->>'subject_code'
    on conflict (classroom_id, subject_id) do update set
      weekly_periods = excluded.weekly_periods,
      double_periods = excluded.double_periods,
      teacher_id = coalesce(excluded.teacher_id, class_subject_requirements.teacher_id)
    returning (xmax = 0)::text into s;  -- true = جديد
    if s is null then
      raise exception 'الفصل % أو المادة % غير موجودة', r->>'classroom_code', r->>'subject_code' using errcode = '23503';
    end if;
    if s = 'true' then n_new := n_new + 1; else n_upd := n_upd + 1; end if;
  end loop;
  stats := stats || jsonb_build_object('requirements', jsonb_build_object('new', n_new, 'updated', n_upd));

  perform app.log_import(stats);
  return stats;
end $$;

grant execute on function public.import_data(jsonb) to authenticated;
revoke execute on function public.import_data(jsonb) from anon, public;
