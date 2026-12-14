-- اختبارات الصلاحيات و RLS: مدير / مسؤول جدولة / مشاهد / غير مسجل
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- عزل الاختبار عن المستخدمين الموجودين محليًا (تُستعاد بعد rollback)
delete from public.audit_logs;
-- الاختبار يعدّ الإصدارات الظاهرة: نبدأ دون إصدارات سابقة (مثل مسودات اختبار الواجهة)
delete from public.schedule_versions where status = 'draft';
delete from auth.users;

-- مستخدمون: أول مستخدم يصبح مديرًا تلقائيًا، والبقية مشاهدون
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'admin@test.local',     '{"full_name":"مدير"}', 'authenticated', 'authenticated');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('22222222-2222-2222-2222-222222222222', 'scheduler@test.local', '{"full_name":"مجدول"}', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'viewer@test.local',    '{"full_name":"مشاهد"}', 'authenticated', 'authenticated');

select is((select role_code from public.user_profiles where id = '11111111-1111-1111-1111-111111111111'),
          'admin', 'أول مستخدم يصبح مدير النظام');
select is((select role_code from public.user_profiles where id = '33333333-3333-3333-3333-333333333333'),
          'viewer', 'المستخدم الجديد مشاهد افتراضيًا');
update public.user_profiles set role_code = 'scheduler' where id = '22222222-2222-2222-2222-222222222222';

-- إصدار مسودة وإصدار معتمد
insert into public.schedule_versions (id, academic_year_id, name, status)
select '00000000-0000-0000-0000-0000000000d1', id, 'مسودة', 'draft' from public.academic_years where is_current;
insert into public.schedule_versions (id, academic_year_id, name)
select '00000000-0000-0000-0000-0000000000d2', id, 'معتمد' from public.academic_years where is_current;
update public.schedule_versions set status = 'approved' where id = '00000000-0000-0000-0000-0000000000d2';

create or replace function pg_temp.login(p uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p::text, true);
end $$;

-- ------------------------------------------------------------- المشاهد
select pg_temp.login('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.teachers), 58, 'المشاهد يرى بيانات المعلمين للعرض');
select is((select count(*)::int from public.schedule_versions), 1, 'المشاهد يرى الإصدار المعتمد فقط');
select is((select name from public.schedule_versions), 'معتمد', 'الإصدار الظاهر للمشاهد هو المعتمد');
select is((select count(*)::int from public.teacher_availability), 0, 'المشاهد لا يرى بيانات التوفر الداخلية');
select throws_ok($$ insert into public.teachers (employee_code, full_name) values ('X1', 'محاولة') $$,
  '42501', null, 'المشاهد لا يضيف معلمين');
select is((select count(*)::int from public.audit_logs), 0, 'المشاهد لا يرى سجل العمليات');
reset role;

-- ------------------------------------------------------------- مسؤول الجدولة
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select lives_ok($$ insert into public.teachers (employee_code, full_name) values ('T-NEW', 'معلم جديد') $$,
  'مسؤول الجدولة يضيف معلمًا');
select is((select count(*)::int from public.schedule_versions), 2, 'مسؤول الجدولة يرى المسودات');
select throws_ok($$ update public.schedule_versions set status = 'approved'
                    where id = '00000000-0000-0000-0000-0000000000d1' $$,
  '42501', null, 'مسؤول الجدولة لا يعتمد الجداول');
select is((select count(*)::int from public.user_profiles), 1, 'مسؤول الجدولة لا يرى ملفات المستخدمين الآخرين');
select throws_ok($$ insert into public.schedule_entries (version_id, classroom_id, subject_id, weekday, period_no,
                     is_override, override_reason)
                    select '00000000-0000-0000-0000-0000000000d1', r.classroom_id, r.subject_id, 0, 1, true, 'سبب'
                    from public.class_subject_requirements r limit 1 $$,
  '42501', null, 'مسؤول الجدولة لا يتجاوز قيدًا إلزاميًا');
reset role;

-- ------------------------------------------------------------- المدير
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ update public.schedule_versions set status = 'approved'
                   where id = '00000000-0000-0000-0000-0000000000d1' $$, 'المدير يعتمد الجدول');
select ok((select count(*) from public.audit_logs) > 0, 'المدير يرى سجل العمليات');
select is((select count(*)::int from public.user_profiles), 3, 'المدير يرى المستخدمين');
select throws_ok($$ update public.user_profiles set role_code = 'viewer'
                    where id = '11111111-1111-1111-1111-111111111111' $$,
  '42501', 'لا يمكن إزالة آخر مدير للنظام', 'لا يمكن إزالة آخر مدير');
reset role;

-- ------------------------------------------------------------- غير المسجل
set local role anon;
select throws_ok($$ select count(*) from public.teachers $$, '42501', null, 'غير المسجل لا يصل للبيانات');
reset role;

select * from finish();
rollback;
