-- =====================================================================
-- 0005: سجل العمليات + سياسات RLS
-- =====================================================================

-- ---------------------------------------------------------------------
-- سجل العمليات (يُكتب بالمُشغّلات فقط)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  school_id   uuid,
  table_name  text not null,
  row_id      uuid,
  action      text not null check (action in ('INSERT','UPDATE','DELETE')),
  old_data    jsonb,
  new_data    jsonb,
  actor       uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index on public.audit_logs (school_id, created_at desc);
create index on public.audit_logs (table_name, row_id);

create or replace function app.audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and v_old = v_new then
    return new;
  end if;
  insert into public.audit_logs (school_id, table_name, row_id, action, old_data, new_data)
  values (coalesce(v_new->>'school_id', v_old->>'school_id')::uuid, tg_table_name,
          coalesce(v_new->>'id', v_old->>'id')::uuid, tg_op, v_old, v_new);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'schools','academic_years','academic_terms','stages','stage_days','timing_profiles','periods',
    'rooms','teachers','teacher_stage_assignments','subjects','teacher_subjects','classrooms',
    'class_subject_requirements','teacher_availability','teacher_preferences','scheduling_rules',
    'duty_locations','duty_periods','duty_requirements','duty_sheets',
    'schedule_runs','schedule_versions','user_profiles','user_permissions']
  loop
    execute format('create trigger t_audit after insert or update or delete on public.%I
                    for each row execute function app.audit()', t);
  end loop;
end $$;

-- حصص الإصدارات ومناوباتها: تدقيق للتعديلات اليدوية فقط (الإدخال الجماعي من المحرك يُسجَّل في schedule_runs)
create trigger t_audit after update or delete on public.schedule_entries
  for each row execute function app.audit();
create trigger t_audit after update or delete on public.duty_assignments
  for each row execute function app.audit();

-- ---------------------------------------------------------------------
-- الإصدار المعتمد أو المؤرشف لا يُعدّل: أي تعديل يتم في إصدار جديد
-- ---------------------------------------------------------------------
create or replace function app.guard_frozen_version() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_status text;
begin
  select status into v_status from public.schedule_versions
   where id = coalesce(new.version_id, old.version_id);
  if v_status in ('approved','archived') then
    raise exception 'هذا الإصدار معتمد أو مؤرشف ولا يمكن تعديله؛ أنشئ نسخة جديدة منه'
      using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

create trigger t_guard_frozen before insert or update or delete on public.schedule_entries
  for each row execute function app.guard_frozen_version();
create trigger t_guard_frozen before insert or update or delete on public.duty_assignments
  for each row execute function app.guard_frozen_version();

-- التجاوز الإداري لقيد إلزامي يتطلب صلاحية
create or replace function app.guard_override() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_override and (tg_op = 'INSERT' or not old.is_override)
     and auth.uid() is not null and not app.can('schedule.override_hard') then
    raise exception 'تجاوز قيد إلزامي يتطلب صلاحية التجاوز الإداري' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger t_guard_override before insert or update on public.schedule_entries
  for each row execute function app.guard_override();
create trigger t_guard_override before insert or update on public.duty_assignments
  for each row execute function app.guard_override();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
-- (أ) بيانات مرجعية: يقرؤها كل مستخدمي المدرسة، ويكتبها المدير ومسؤول الجدولة
do $$
declare t text;
begin
  foreach t in array array[
    'academic_years','academic_terms','stages','stage_days','timing_profiles','periods','rooms',
    'teachers','teacher_stage_assignments','subjects','teacher_subjects','classrooms',
    'class_subject_requirements','duty_locations','duty_periods','duty_requirements','duty_sheets']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy read_school on public.%I for select to authenticated
                     using (school_id = app.current_school_id())$p$, t);
    execute format($p$create policy write_staff on public.%I for all to authenticated
                     using (school_id = app.current_school_id() and app.can('data.write'))
                     with check (school_id = app.current_school_id() and app.can('data.write'))$p$, t);
  end loop;
end $$;

-- (ب) بيانات داخلية للجدولة: للمدير ومسؤول الجدولة فقط
do $$
declare t text;
begin
  foreach t in array array[
    'teacher_availability','teacher_preferences','scheduling_rules','schedule_runs','schedule_issues']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy staff_all on public.%I for all to authenticated
                     using (school_id = app.current_school_id() and app.has_role('admin','scheduler'))
                     with check (school_id = app.current_school_id() and app.has_role('admin','scheduler'))$p$, t);
  end loop;
end $$;

-- (ج) الإصدارات والحصص والمناوبات: المشاهد يرى المعتمد فقط
alter table public.schedule_versions enable row level security;
create policy read_versions on public.schedule_versions for select to authenticated
  using (school_id = app.current_school_id()
         and (app.has_role('admin','scheduler') or status = 'approved'));
create policy write_versions on public.schedule_versions for all to authenticated
  using (school_id = app.current_school_id() and app.has_role('admin','scheduler'))
  with check (school_id = app.current_school_id() and app.has_role('admin','scheduler'));

do $$
declare t text;
begin
  foreach t in array array['schedule_entries','duty_assignments']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy read_rows on public.%I for select to authenticated
      using (school_id = app.current_school_id() and (app.has_role('admin','scheduler')
             or exists (select 1 from public.schedule_versions v
                         where v.id = version_id and v.status = 'approved')))$p$, t);
    execute format($p$create policy write_rows on public.%I for all to authenticated
      using (school_id = app.current_school_id() and app.has_role('admin','scheduler'))
      with check (school_id = app.current_school_id() and app.has_role('admin','scheduler'))$p$, t);
  end loop;
end $$;

alter table public.schedule_change_log enable row level security;
create policy read_log on public.schedule_change_log for select to authenticated
  using (school_id = app.current_school_id() and app.has_role('admin','scheduler'));
create policy insert_log on public.schedule_change_log for insert to authenticated
  with check (school_id = app.current_school_id() and app.has_role('admin','scheduler'));

-- (د) المدرسة والمستخدمون
alter table public.schools enable row level security;
create policy read_school on public.schools for select to authenticated
  using (id = app.current_school_id());
create policy admin_update on public.schools for update to authenticated
  using (id = app.current_school_id() and app.has_role('admin'))
  with check (id = app.current_school_id() and app.has_role('admin'));

alter table public.roles enable row level security;
create policy read_roles on public.roles for select to authenticated using (true);

alter table public.user_profiles enable row level security;
create policy read_profiles on public.user_profiles for select to authenticated
  using (id = auth.uid() or (school_id = app.current_school_id() and app.can('users.manage')));
create policy admin_manage on public.user_profiles for update to authenticated
  using (school_id = app.current_school_id() and app.can('users.manage'))
  with check (school_id = app.current_school_id() and app.can('users.manage'));

-- المدير لا يستطيع خفض دوره بنفسه (منع إقفال النظام دون مدير)
create or replace function app.guard_last_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role_code = 'admin' and (new.role_code <> 'admin' or not new.is_active)
     and not exists (select 1 from public.user_profiles
                      where school_id = old.school_id and role_code = 'admin'
                        and is_active and id <> old.id) then
    raise exception 'لا يمكن إزالة آخر مدير للنظام' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger t_guard_last_admin before update on public.user_profiles
  for each row execute function app.guard_last_admin();

alter table public.user_permissions enable row level security;
create policy admin_perms on public.user_permissions for all to authenticated
  using (app.can('users.manage') and exists (select 1 from public.user_profiles p
          where p.id = user_id and p.school_id = app.current_school_id()))
  with check (app.can('users.manage') and exists (select 1 from public.user_profiles p
          where p.id = user_id and p.school_id = app.current_school_id()));

alter table public.audit_logs enable row level security;
create policy admin_read_audit on public.audit_logs for select to authenticated
  using (school_id = app.current_school_id() and app.has_role('admin'));

-- لا وصول لغير المسجلين
revoke all on all tables in schema public from anon;
