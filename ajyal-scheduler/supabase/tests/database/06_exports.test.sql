-- اختبارات المرحلة الخامسة: سجل التصدير وصلاحياته، وقواعد الجدولة الجديدة
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

delete from public.audit_logs;
delete from auth.users;
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'a@t.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 's@t.local', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'v@t.local', 'authenticated', 'authenticated');
update public.user_profiles set role_code = 'scheduler' where id = '22222222-2222-2222-2222-222222222222';
update public.user_profiles set role_code = 'viewer' where id = '33333333-3333-3333-3333-333333333333';

create or replace function pg_temp.login(p uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p::text, true);
end $$;
create or replace function pg_temp.su() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); end $$;

delete from public.schedule_versions;
insert into public.schedule_versions (id, academic_year_id, name, kind, status)
select 'aaaaaaaa-0000-0000-0000-0000000000d1'::uuid, id, 'مسودة', 'regular', 'draft' from public.academic_years where is_current;
insert into public.schedule_versions (id, academic_year_id, name, kind, status)
select 'aaaaaaaa-0000-0000-0000-0000000000a1'::uuid, id, 'معتمد', 'exams', 'approved' from public.academic_years where is_current;

-- قواعد الجدولة
select ok(exists (select 1 from public.scheduling_rules where code = 'vary_subject_periods' and is_enabled and not is_hard),
  'قاعدة تنويع أوقات المادة موجودة ومفعّلة وتفضيلية');
select ok(not exists (select 1 from public.scheduling_rules where code = 'homeroom_early' and is_enabled),
  'قاعدة تثبيت معلم الفصل في الحصة الأولى معطّلة افتراضيًا');

-- مسؤول الجدولة يصدّر المسودة ويُسجَّل
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.log_export('aaaaaaaa-0000-0000-0000-0000000000d1', '{"format":"pdf","title":"س"}') $$,
  'مسؤول الجدولة يصدّر مسودة');
-- المشاهد يصدّر المعتمد فقط
select pg_temp.login('33333333-3333-3333-3333-333333333333');
select lives_ok($$ select public.log_export('aaaaaaaa-0000-0000-0000-0000000000a1', '{"format":"xlsx"}') $$,
  'المشاهد يصدّر الجدول المعتمد');
select throws_ok($$ select public.log_export('aaaaaaaa-0000-0000-0000-0000000000d1', '{}') $$, '42501', null,
  'المشاهد لا يصدّر مسودة');
select throws_ok($$ select public.log_export('aaaaaaaa-0000-0000-0000-00000000ffff', '{}') $$, '42501', null,
  'إصدار غير موجود يُرفض');
-- غير المسجّل
select pg_temp.su();
set local role anon;
select throws_ok($$ select public.log_export('aaaaaaaa-0000-0000-0000-0000000000a1', '{}') $$, '42501', null,
  'الزائر لا يستطيع التسجيل');
reset role;

select pg_temp.su();
select is((select count(*)::int from public.audit_logs where action = 'EXPORT'), 2, 'سُجّلت عمليتا التصدير الناجحتان فقط');
select is((select array_agg(actor order by actor) from public.audit_logs where action = 'EXPORT'),
  array['22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333']::uuid[], 'باسم من صدّر');

select * from finish();
rollback;
