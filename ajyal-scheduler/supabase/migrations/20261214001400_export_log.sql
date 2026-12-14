-- =====================================================================
-- سجل عمليات التصدير (Excel/PDF): من صدّر أي جدول أو تقرير ومتى
-- =====================================================================
alter table public.audit_logs drop constraint if exists audit_logs_action_check;
alter table public.audit_logs add constraint audit_logs_action_check
  check (action in ('INSERT','UPDATE','DELETE','IMPORT','EXPORT'));

create or replace function public.log_export(p_version uuid, p_details jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;
  -- الإصدار من مدرسة المستخدم؛ والمشاهد يصدّر المعتمد فقط
  if not exists (select 1 from public.schedule_versions v
                 where v.id = p_version and v.school_id = app.current_school_id()
                   and (v.status = 'approved' or app.can('data.write'))) then
    raise exception 'الإصدار غير متاح' using errcode = '42501';
  end if;
  insert into public.audit_logs (school_id, table_name, row_id, action, new_data, actor)
  values (app.current_school_id(), 'export', p_version, 'EXPORT', p_details, auth.uid());
end $$;
revoke execute on function public.log_export(uuid, jsonb) from public, anon;
grant execute on function public.log_export(uuid, jsonb) to authenticated;
