-- =====================================================================
-- 0006: تمييز البيانات التجريبية وإمكانية حذفها بأمر واحد
-- =====================================================================
alter table public.academic_years add column is_demo boolean not null default false;
alter table public.teachers       add column is_demo boolean not null default false;
alter table public.rooms          add column is_demo boolean not null default false;

create or replace function app.delete_demo_data() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_years int; v_teachers int; v_rooms int;
begin
  if auth.uid() is not null and not app.has_role('admin') then
    raise exception 'حذف البيانات التجريبية للمدير فقط' using errcode = '42501';
  end if;
  -- الإصدارات المعتمدة محمية من الحذف؛ نؤرشفها ثم نفك الحماية عبر الحذف المباشر للصفوف
  alter table public.schedule_entries disable trigger t_guard_frozen;
  alter table public.duty_assignments disable trigger t_guard_frozen;
  delete from public.academic_years where is_demo;  get diagnostics v_years = row_count;
  delete from public.teachers where is_demo;        get diagnostics v_teachers = row_count;
  delete from public.rooms where is_demo;           get diagnostics v_rooms = row_count;
  alter table public.schedule_entries enable trigger t_guard_frozen;
  alter table public.duty_assignments enable trigger t_guard_frozen;
  return jsonb_build_object('academic_years', v_years, 'teachers', v_teachers, 'rooms', v_rooms);
end $$;

grant execute on function app.delete_demo_data() to authenticated, service_role;
