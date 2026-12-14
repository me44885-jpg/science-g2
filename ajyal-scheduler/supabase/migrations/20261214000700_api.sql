-- =====================================================================
-- 0007: واجهات RPC عامة (مخطط app غير مكشوف عبر الـ API) + تخزين الشعارات
-- =====================================================================

create or replace function public.dashboard_stats(p_year uuid) returns jsonb
language sql stable security invoker as $$ select app.dashboard_stats(p_year) $$;

create or replace function public.version_conflicts(p_version uuid)
returns table (code text, message text, teacher_id uuid, classroom_id uuid, room_id uuid,
               entry_ids uuid[], overridden boolean)
language sql stable security invoker as $$ select * from app.version_conflicts(p_version) $$;

create or replace function public.delete_demo_data() returns jsonb
language sql volatile security invoker as $$ select app.delete_demo_data() $$;

create or replace function public.my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'full_name', p.full_name, 'role_code', p.role_code, 'role_name', r.name,
    'school_id', p.school_id, 'school_name', s.name, 'logo_path', s.logo_path,
    'can_write', app.can('data.write'), 'can_approve', app.can('schedule.approve'),
    'can_manage_users', app.can('users.manage'), 'can_override', app.can('schedule.override_hard'))
  from public.user_profiles p
  join public.roles r on r.code = p.role_code
  join public.schools s on s.id = p.school_id
  where p.id = auth.uid() and p.is_active
$$;

revoke execute on function public.dashboard_stats(uuid), public.version_conflicts(uuid),
  public.delete_demo_data(), public.my_profile() from anon, public;
grant execute on function public.dashboard_stats(uuid), public.version_conflicts(uuid),
  public.delete_demo_data(), public.my_profile() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- تخزين شعارات المدرسة والترويسة
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 2097152,
        array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do nothing;

create policy branding_read on storage.objects for select to authenticated
  using (bucket_id = 'branding');
create policy branding_admin_write on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and app.has_role('admin'));
create policy branding_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'branding' and app.has_role('admin'));
create policy branding_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and app.has_role('admin'));
