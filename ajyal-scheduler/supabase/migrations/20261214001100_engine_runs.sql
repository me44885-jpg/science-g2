-- =====================================================================
-- المرحلة الثالثة: حفظ نتيجة محرك الجدولة دفعة واحدة
-- =====================================================================

-- معرّف مهمة المحرك وقت التشغيل (للمتابعة)
alter table public.schedule_runs add column if not exists engine_job_id text;
alter table public.schedule_runs add column if not exists version_id uuid references public.schedule_versions(id) on delete set null;

-- ---------------------------------------------------------------------
-- save_run_result: يحفظ ناتج المحرك مرة واحدة فقط لكل تشغيل
--   * الحل الكامل → إصدار مسودة جديد + الحصص + المناوبات + الملاحظات
--   * الاستحالة → الملاحظات وأسبابها فقط، دون أي إصدار
--   * فحص مستقل داخل قاعدة البيانات: إن وُجد تعارض إلزامي يُلغى الإصدار ويُسجل الفشل
-- ---------------------------------------------------------------------
create or replace function public.save_run_result(p_run uuid, p jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  r          public.schedule_runs;
  v_status   text := p->>'status';
  v_version  uuid;
  v_fair     double precision := nullif(p#>>'{fairness,overall}', '')::double precision;
  v_bad      int;
  v_entries  int := 0;
  v_duties   int := 0;
begin
  if not app.has_role('admin', 'scheduler') then
    raise exception 'إنشاء الجداول للمدير ومسؤول الجدولة فقط' using errcode = '42501';
  end if;
  select * into r from public.schedule_runs where id = p_run for update;
  if not found then
    raise exception 'عملية التشغيل غير موجودة' using errcode = 'P0002';
  end if;
  if r.status not in ('queued', 'running') then
    -- حُفظت مسبقًا (طلبان متزامنان): لا شيء
    return jsonb_build_object('run_id', r.id, 'status', r.status, 'version_id', r.version_id, 'already', true);
  end if;
  if v_status not in ('complete', 'complete_with_warnings', 'infeasible') then
    raise exception 'حالة غير معروفة من المحرك: %', v_status using errcode = '22023';
  end if;

  if v_status <> 'infeasible' then
    begin
      insert into public.schedule_versions (school_id, academic_year_id, run_id, name, kind, fairness_score, metrics, notes)
      values (r.school_id, r.academic_year_id, r.id,
              coalesce(nullif(r.params->>'version_name', ''), 'جدول ' || to_char(now(), 'YYYY-MM-DD HH24:MI')),
              coalesce(nullif(r.params->>'kind', ''), 'regular'), v_fair,
              jsonb_build_object('fairness', p->'fairness', 'stats', p->'stats'),
              nullif(r.params->>'notes', ''))
      returning id into v_version;

      with b as (
        select blk, gen_random_uuid() as id
        from (select distinct e->>'block' as blk from jsonb_array_elements(p->'entries') e where e->>'block' is not null) x
      )
      insert into public.schedule_entries (school_id, version_id, classroom_id, subject_id, teacher_id, room_id, weekday, period_no, block_id)
      select r.school_id, v_version, (e->>'classroom_id')::uuid, (e->>'subject_id')::uuid,
             nullif(e->>'teacher_id', '')::uuid, nullif(e->>'room_id', '')::uuid,
             (e->>'weekday')::smallint, (e->>'period_no')::smallint, b.id
      from jsonb_array_elements(p->'entries') e
      left join b on b.blk = e->>'block';
      get diagnostics v_entries = row_count;

      insert into public.duty_assignments (school_id, version_id, duty_requirement_id, teacher_id, weekday)
      select r.school_id, v_version, (d->>'duty_requirement_id')::uuid, (d->>'teacher_id')::uuid, (d->>'weekday')::smallint
      from jsonb_array_elements(coalesce(p->'duties', '[]'::jsonb)) d;
      get diagnostics v_duties = row_count;

      -- فحص مستقل: لا يُحفظ جدول فيه تعارض إلزامي
      select count(*) into v_bad from app.version_conflicts(v_version) c where not c.overridden;
      if v_bad > 0 then
        raise exception 'conflicts:%', v_bad using errcode = 'P0001';
      end if;
    exception when others then
      -- يُلغى الإصدار وكل ما أُدرج معه (نقطة حفظ ضمنية)، ويُسجل الفشل
      update public.schedule_runs
         set status = 'failed', progress = 100, finished_at = now(),
             error = case when sqlerrm like 'conflicts:%'
                          then 'رفضت قاعدة البيانات الجدول: ' || split_part(sqlerrm, ':', 2) || ' تعارض إلزامي'
                          else 'تعذّر حفظ الجدول: ' || sqlerrm end,
             solver_stats = p->'stats'
       where id = r.id;
      return jsonb_build_object('run_id', r.id, 'status', 'failed');
    end;
  end if;

  insert into public.schedule_issues (school_id, run_id, version_id, severity, code, message, suggestion, details)
  select r.school_id, r.id, v_version, i->>'severity', i->>'code', i->>'message', nullif(i->>'suggestion', ''),
         coalesce(i->'details', '{}'::jsonb)
  from jsonb_array_elements(coalesce(p->'issues', '[]'::jsonb)) i
  where i->>'severity' in ('hard', 'soft', 'info');

  update public.schedule_runs
     set status = v_status, progress = 100, finished_at = now(), version_id = v_version,
         fairness_score = v_fair, objective = nullif(p#>>'{stats,objective}', '')::double precision,
         solver_stats = p->'stats', progress_message = null,
         summary = jsonb_build_object(
           'entries', v_entries, 'duties', v_duties,
           'hard', (select count(*) from jsonb_array_elements(coalesce(p->'issues', '[]')) i where i->>'severity' = 'hard'),
           'soft', (select count(*) from jsonb_array_elements(coalesce(p->'issues', '[]')) i where i->>'severity' = 'soft'),
           'stage', p->>'stage')
   where id = r.id;

  return jsonb_build_object('run_id', r.id, 'status', v_status, 'version_id', v_version, 'entries', v_entries, 'duties', v_duties);
end $$;

revoke execute on function public.save_run_result(uuid, jsonb) from public, anon;
grant execute on function public.save_run_result(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- تدقيق schedule_runs: بلا لقطة البيانات (كبيرة)، ولا يُسجَّل تحديث التقدم — فقط الإنشاء وتغيّر الحالة والحذف
-- ---------------------------------------------------------------------
create or replace function app.audit_run() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) - 'input_snapshot' - 'solver_stats' end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) - 'input_snapshot' - 'solver_stats' end;
begin
  if tg_op = 'UPDATE' and old.status is not distinct from new.status then
    return new;
  end if;
  insert into public.audit_logs (school_id, table_name, row_id, action, old_data, new_data)
  values (coalesce(v_new->>'school_id', v_old->>'school_id')::uuid, tg_table_name,
          coalesce(v_new->>'id', v_old->>'id')::uuid, tg_op, v_old, v_new);
  return coalesce(new, old);
end $$;

drop trigger if exists t_audit on public.schedule_runs;
create trigger t_audit after insert or update or delete on public.schedule_runs
  for each row execute function app.audit_run();
