-- =====================================================================
-- 0008: سجل العمليات — تحديد المدرسة للجداول التي لا تحمل school_id
-- (schools نفسها، و user_permissions عبر ملف المستخدم)
-- =====================================================================
create or replace function app.audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_school uuid;
begin
  if tg_op = 'UPDATE' and v_old = v_new then
    return new;
  end if;
  v_school := case tg_table_name
    when 'schools' then (v_row->>'id')::uuid
    when 'user_permissions' then (select school_id from public.user_profiles where id = (v_row->>'user_id')::uuid)
    else (v_row->>'school_id')::uuid
  end;
  insert into public.audit_logs (school_id, table_name, row_id, action, old_data, new_data)
  values (v_school, tg_table_name, (v_row->>'id')::uuid, tg_op, v_old, v_new);
  return coalesce(new, old);
end $$;

update public.audit_logs set school_id = row_id where table_name = 'schools' and school_id is null;
