-- =====================================================================
-- المرحلة الرابعة: التعديل اليدوي الآمن، نسخ الإصدارات، الاعتماد
-- =====================================================================

-- التبديل بين حصتين في الفصل نفسه يحتاج فحص التفرد في نهاية العملية
alter table public.schedule_entries
  drop constraint schedule_entries_version_id_classroom_id_weekday_period_no_key,
  add constraint schedule_entries_version_id_classroom_id_weekday_period_no_key
      unique (version_id, classroom_id, weekday, period_no) deferrable initially immediate;

-- ---------------------------------------------------------------------
-- قيود إضافية تُفحص في الإصدار (تكمل version_conflicts الأساسية)
-- ---------------------------------------------------------------------
alter function app.version_conflicts(uuid) rename to version_conflicts_base;

create or replace function app.version_conflicts_extra(p_version uuid)
returns table (code text, message text, teacher_id uuid, classroom_id uuid, room_id uuid,
               entry_ids uuid[], overridden boolean)
language sql stable security definer set search_path = public as $$
with e as (
  select e.*, c.stage_id from public.schedule_entries e
  join public.classrooms c on c.id = e.classroom_id
  where e.version_id = p_version
),
slot as (
  select stage_id, weekday, period_no, seq from public.v_lesson_slots where is_default
)
-- 11) الحصة المتصلة: حصتان في اليوم نفسه متجاورتان دون فاصل
select 'double_broken', 'الحصة المتصلة لم تعد في حصتين متجاورتين دون فاصل',
       min(e.teacher_id::text)::uuid, min(e.classroom_id::text)::uuid, null::uuid, array_agg(e.id), bool_or(e.is_override)
from e left join slot s on s.stage_id = e.stage_id and s.weekday = e.weekday and s.period_no = e.period_no
where e.block_id is not null
group by e.block_id
having count(*) <> 2 or count(distinct e.weekday) <> 1 or max(s.seq) - min(s.seq) <> 1 or count(s.seq) <> 2

union all
-- 12) تجاوز الحد اليومي لحصص المعلم
select 'teacher_daily_max', 'حصص المعلم في هذا اليوم تتجاوز حده اليومي',
       e.teacher_id, null::uuid, null::uuid, array_agg(e.id), bool_or(e.is_override)
from e join public.teachers t on t.id = e.teacher_id
group by e.teacher_id, e.weekday, t.daily_max
having count(*) > t.daily_max

union all
-- 13) حصة في يوم ليس من أيام عمل المعلم
select 'teacher_workday', 'الحصة في يوم ليس من أيام عمل المعلم',
       e.teacher_id, e.classroom_id, null::uuid, array[e.id], e.is_override
from e join public.teachers t on t.id = e.teacher_id
where not (e.weekday = any(t.workdays))

union all
-- 14) تجاوز الحد اليومي لحصص المادة في الفصل
select 'subject_daily_max', 'حصص المادة في الفصل في هذا اليوم تتجاوز الحد اليومي',
       null::uuid, e.classroom_id, null::uuid, array_agg(e.id), bool_or(e.is_override)
from e join public.subjects s on s.id = e.subject_id
group by e.classroom_id, e.subject_id, e.weekday, s.max_per_day
having count(*) > greatest(s.max_per_day, case when bool_or(e.block_id is not null) then 2 else 1 end)

union all
-- 15) مادة لا تُوضع في الحصة الأخيرة
select 'last_period', 'المادة لا تُوضع في الحصة الأخيرة من اليوم',
       e.teacher_id, e.classroom_id, null::uuid, array[e.id], e.is_override
from e join public.subjects s on s.id = e.subject_id and not s.allow_last_period
where e.period_no = (select max(x.period_no) from slot x where x.stage_id = e.stage_id and x.weekday = e.weekday)

union all
-- 16) معلم مستثنى من المناوبة أو لا يشارك فيها
select 'duty_not_eligible', 'المعلم مستثنى من هذه المناوبة أو لا يشارك في المناوبات',
       d.teacher_id, null::uuid, null::uuid, array[]::uuid[], d.is_override
from public.duty_assignments d
join public.duty_requirements r on r.id = d.duty_requirement_id
join public.teachers t on t.id = d.teacher_id
where d.version_id = p_version
  and (not t.can_do_duty or d.teacher_id = any(r.excluded_teacher_ids)
       or (cardinality(r.eligible_teacher_ids) > 0 and not d.teacher_id = any(r.eligible_teacher_ids))
       or not (d.weekday = any(t.workdays)))
$$;

create or replace function app.version_conflicts(p_version uuid)
returns table (code text, message text, teacher_id uuid, classroom_id uuid, room_id uuid,
               entry_ids uuid[], overridden boolean)
language sql stable security definer set search_path = public as $$
  select * from app.version_conflicts_base(p_version)
  union all
  select * from app.version_conflicts_extra(p_version)
$$;
grant execute on function app.version_conflicts(uuid), app.version_conflicts_extra(uuid), app.version_conflicts_base(uuid)
  to authenticated, service_role;

-- مفتاح ثابت لكل تعارض للمقارنة قبل التعديل وبعده
create or replace function app.conflict_keys(p_version uuid)
returns table (k text, code text, message text, teacher_id uuid, classroom_id uuid, room_id uuid, entry_ids uuid[], overridden boolean)
language sql stable security definer set search_path = public as $$
  select c.code || '|' || coalesce(c.teacher_id::text, '') || '|' || coalesce(c.classroom_id::text, '') || '|' ||
         coalesce(c.room_id::text, '') || '|' || coalesce((select string_agg(x::text, ',' order by x) from unnest(c.entry_ids) x), ''),
         c.*
  from app.version_conflicts(p_version) c
$$;

-- ---------------------------------------------------------------------
-- apply_schedule_change: نقل/تبديل حصص، تغيير معلم، تغيير مناوب
--   p_ops: [{"op":"move","id":..,"weekday":..,"period_no":..},
--           {"op":"teacher","id":..,"teacher_id":..},
--           {"op":"duty_teacher","id":..,"teacher_id":..}]
--   * يفحص التعارضات الجديدة التي يسببها التعديل فقط
--   * p_dry_run: فحص دون حفظ (للتحذير قبل الاعتماد)
--   * تعارض إلزامي جديد يمنع الحفظ، إلا بتجاوز إداري مسبب لمن يملك الصلاحية (يُسجَّل)
-- ---------------------------------------------------------------------
create or replace function public.apply_schedule_change(p_version uuid, p_ops jsonb, p_reason text default null,
                                                        p_dry_run boolean default false, p_action text default 'move')
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_status text;
  v_ids uuid[];
  v_dids uuid[];
  v_eb jsonb; v_ea jsonb; v_db jsonb; v_da jsonb;
  v_new jsonb;
  v_applied boolean := false;
  v_reason text := nullif(btrim(p_reason), '');
  v_can_override boolean := app.can('schedule.override_hard');
begin
  if not app.has_role('admin', 'scheduler') then
    raise exception 'تعديل الجداول للمدير ومسؤول الجدولة فقط' using errcode = '42501';
  end if;
  select status into v_status from public.schedule_versions where id = p_version;
  if not found then raise exception 'الإصدار غير موجود' using errcode = 'P0002'; end if;
  if v_status <> 'draft' then
    raise exception 'هذا الإصدار معتمد أو مؤرشف ولا يمكن تعديله؛ أنشئ نسخة جديدة منه' using errcode = '42501';
  end if;

  v_ids := array(select distinct (o->>'id')::uuid from jsonb_array_elements(p_ops) o where o->>'op' in ('move', 'teacher'));
  v_dids := array(select distinct (o->>'id')::uuid from jsonb_array_elements(p_ops) o where o->>'op' = 'duty_teacher');
  if (select count(*) from public.schedule_entries where id = any(v_ids) and version_id = p_version) <> cardinality(v_ids)
     or (select count(*) from public.duty_assignments where id = any(v_dids) and version_id = p_version) <> cardinality(v_dids) then
    raise exception 'بعض الحصص المطلوب تعديلها غير موجودة في هذا الإصدار (ربما عُدّلت للتو) — حدّث الصفحة' using errcode = 'P0002';
  end if;

  select coalesce(jsonb_agg(to_jsonb(e) order by e.id), '[]') into v_eb from public.schedule_entries e where e.id = any(v_ids);
  select coalesce(jsonb_agg(to_jsonb(d) order by d.id), '[]') into v_db from public.duty_assignments d where d.id = any(v_dids);
  create temp table if not exists _before_keys (k text) on commit drop;
  truncate _before_keys;
  insert into _before_keys select k from app.conflict_keys(p_version);

  begin
    set constraints public.schedule_entries_version_id_classroom_id_weekday_period_no_key deferred;
    update public.schedule_entries e
       set weekday   = coalesce((o->>'weekday')::smallint, e.weekday),
           period_no = coalesce((o->>'period_no')::smallint, e.period_no)
      from jsonb_array_elements(p_ops) o
     where o->>'op' = 'move' and e.id = (o->>'id')::uuid;
    update public.schedule_entries e
       set teacher_id = nullif(o->>'teacher_id', '')::uuid
      from jsonb_array_elements(p_ops) o
     where o->>'op' = 'teacher' and e.id = (o->>'id')::uuid;
    update public.duty_assignments d
       set teacher_id = (o->>'teacher_id')::uuid
      from jsonb_array_elements(p_ops) o
     where o->>'op' = 'duty_teacher' and d.id = (o->>'id')::uuid;
    begin
      set constraints public.schedule_entries_version_id_classroom_id_weekday_period_no_key immediate;
    exception when unique_violation then
      raise exception 'الفصل لديه حصة أخرى في هذا الوقت؛ انقلها بالتبديل' using errcode = '23505';
    end;

    select jsonb_agg(jsonb_build_object(
             'code', c.code, 'message', c.message,
             'teacher', (select full_name from public.teachers where id = c.teacher_id),
             'classroom', (select name from public.classrooms where id = c.classroom_id),
             'room', (select name from public.rooms where id = c.room_id),
             'entry_ids', to_jsonb(c.entry_ids)))
      into v_new
      from app.conflict_keys(p_version) c
     where not c.overridden and c.k not in (select k from _before_keys);

    if p_dry_run or (v_new is not null and (v_reason is null or not v_can_override)) then
      raise exception using errcode = 'P0099', message = 'rollback';
    end if;

    if v_new is not null then
      update public.schedule_entries set is_override = true, override_reason = v_reason where id = any(v_ids);
      update public.duty_assignments set is_override = true, override_reason = v_reason where id = any(v_dids);
    end if;
    select coalesce(jsonb_agg(to_jsonb(e) order by e.id), '[]') into v_ea from public.schedule_entries e where e.id = any(v_ids);
    select coalesce(jsonb_agg(to_jsonb(d) order by d.id), '[]') into v_da from public.duty_assignments d where d.id = any(v_dids);
    insert into public.schedule_change_log (school_id, version_id, action, before, after, override_reason)
    select school_id, id, coalesce(nullif(p_action, ''), 'move'),
           jsonb_build_object('entries', v_eb, 'duties', v_db), jsonb_build_object('entries', v_ea, 'duties', v_da),
           case when v_new is not null then v_reason end
    from public.schedule_versions where id = p_version;
    update public.schedule_versions set updated_at = now() where id = p_version;
    v_applied := true;
  exception when sqlstate 'P0099' then
    null;  -- أُلغيت التغييرات (فحص فقط، أو تعارض دون تجاوز مصرح)
  end;

  return jsonb_build_object(
    'applied', v_applied, 'dry_run', p_dry_run,
    'conflicts', coalesce(v_new, '[]'::jsonb),
    'can_override', v_can_override,
    'before', jsonb_build_object('entries', v_eb, 'duties', v_db));
end $$;

revoke execute on function public.apply_schedule_change(uuid, jsonb, text, boolean, text) from public, anon;
grant execute on function public.apply_schedule_change(uuid, jsonb, text, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- copy_version: نسخة مسودة من أي إصدار (للتعديل على المعتمد، أو استعادة إصدار سابق)
-- ---------------------------------------------------------------------
create or replace function public.copy_version(p_version uuid, p_name text, p_kind text default null, p_notes text default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v public.schedule_versions; v_new uuid;
begin
  if not app.has_role('admin', 'scheduler') then
    raise exception 'إنشاء الإصدارات للمدير ومسؤول الجدولة فقط' using errcode = '42501';
  end if;
  select * into v from public.schedule_versions where id = p_version;
  if not found then raise exception 'الإصدار غير موجود' using errcode = 'P0002'; end if;
  insert into public.schedule_versions (school_id, academic_year_id, run_id, parent_version_id, name, kind, fairness_score, metrics, notes)
  values (v.school_id, v.academic_year_id, v.run_id, v.id, coalesce(nullif(btrim(p_name), ''), v.name || ' (نسخة)'),
          coalesce(nullif(p_kind, ''), v.kind), v.fairness_score, v.metrics, coalesce(p_notes, v.notes))
  returning id into v_new;

  perform set_config('app.copying_version', 'on', true);
  with blocks as (
    select block_id as old_id, gen_random_uuid() as new_id
    from public.schedule_entries where version_id = v.id and block_id is not null group by block_id
  )
  insert into public.schedule_entries (school_id, version_id, classroom_id, subject_id, teacher_id, room_id, weekday, period_no,
                                       block_id, is_locked, is_override, override_reason)
  select e.school_id, v_new, e.classroom_id, e.subject_id, e.teacher_id, e.room_id, e.weekday, e.period_no,
         b.new_id, e.is_locked, e.is_override, e.override_reason
  from public.schedule_entries e left join blocks b on b.old_id = e.block_id
  where e.version_id = v.id;

  insert into public.duty_assignments (school_id, version_id, duty_requirement_id, teacher_id, weekday, is_locked, is_override, override_reason)
  select school_id, v_new, duty_requirement_id, teacher_id, weekday, is_locked, is_override, override_reason
  from public.duty_assignments where version_id = v.id;
  perform set_config('app.copying_version', '', true);

  insert into public.schedule_change_log (school_id, version_id, action, before, after)
  values (v.school_id, v_new, 'copy', jsonb_build_object('from_version', v.id, 'from_name', v.name), null);
  return v_new;
end $$;
revoke execute on function public.copy_version(uuid, text, text, text) from public, anon;
grant execute on function public.copy_version(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- approve_version: يعتمد الإصدار ويؤرشف المعتمد السابق من النوع نفسه (معاملة واحدة)
-- ---------------------------------------------------------------------
create or replace function public.approve_version(p_version uuid)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare v public.schedule_versions; v_archived int;
begin
  if not app.can('schedule.approve') then
    raise exception 'اعتماد الجدول يتطلب صلاحية مدير النظام' using errcode = '42501';
  end if;
  select * into v from public.schedule_versions where id = p_version for update;
  if not found then raise exception 'الإصدار غير موجود' using errcode = 'P0002'; end if;
  if v.status = 'approved' then return jsonb_build_object('archived', 0); end if;
  update public.schedule_versions set status = 'archived'
   where academic_year_id = v.academic_year_id and kind = v.kind and status = 'approved' and id <> v.id;
  get diagnostics v_archived = row_count;
  update public.schedule_versions set status = 'approved' where id = v.id;   -- المُشغّل يمنع الاعتماد عند وجود تعارض
  return jsonb_build_object('archived', v_archived);
end $$;
revoke execute on function public.approve_version(uuid) from public, anon;
grant execute on function public.approve_version(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- حماية حالة الإصدار: المعتمد والمؤرشف لا يعودان مسودة، وتغيير حالة المعتمد للمدير فقط
-- ---------------------------------------------------------------------
create or replace function app.guard_version_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'draft' and old.status in ('approved', 'archived') then
    raise exception 'لا يعود الإصدار المعتمد أو المؤرشف مسودة؛ أنشئ نسخة منه للتعديل' using errcode = '42501';
  end if;
  if old.status = 'approved' and new.status <> 'approved'
     and auth.uid() is not null and not app.can('schedule.approve') then
    raise exception 'أرشفة الجدول المعتمد تتطلب صلاحية مدير النظام' using errcode = '42501';
  end if;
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

-- لا يُحذف إلا المسودات (الإصدارات المعتمدة والمؤرشفة سجل دائم)
create or replace function app.guard_version_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status <> 'draft' and auth.uid() is not null then
    raise exception 'لا تُحذف إلا المسودات؛ الإصدارات المعتمدة والمؤرشفة محفوظة للرجوع إليها' using errcode = '42501';
  end if;
  return old;
end $$;
drop trigger if exists t_guard_version_delete on public.schedule_versions;
create trigger t_guard_version_delete before delete on public.schedule_versions
  for each row execute function app.guard_version_delete();

-- نسخ إصدار يحمل تجاوزات سابقة ليس تجاوزًا جديدًا: يُسمح به أثناء copy_version فقط
-- (الإعداد محلي للمعاملة، ولا تصل إليه واجهة الـ API)
create or replace function app.guard_override() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_override and (tg_op = 'INSERT' or not old.is_override)
     and auth.uid() is not null and not app.can('schedule.override_hard')
     and coalesce(current_setting('app.copying_version', true), '') <> 'on' then
    raise exception 'تجاوز قيد إلزامي يتطلب صلاحية التجاوز الإداري' using errcode = '42501';
  end if;
  return new;
end $$;
