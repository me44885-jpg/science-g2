-- اختبارات المرحلة الثانية: دوال إدخال البيانات والاستيراد
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

delete from public.audit_logs;
delete from auth.users;
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'a@t.local', 'authenticated', 'authenticated');
insert into auth.users (id, email, aud, role) values
  ('22222222-2222-2222-2222-222222222222', 's@t.local', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'v@t.local', 'authenticated', 'authenticated');
update public.user_profiles set role_code = 'scheduler' where id = '22222222-2222-2222-2222-222222222222';

create or replace function pg_temp.login(p uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p::text, true);
end $$;
create temp table ids as
  select (select id from public.stages where code = 'primary_lower') as lower,
         (select id from public.stages where code = 'primary_upper') as upper;
grant select on ids to authenticated;

-- ------------------------------------------------ save_teacher
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.save_teacher(jsonb_build_object(
  'employee_code','T-SHARED','full_name','مشترك','weekly_load_target',20,'weekly_load_max',24,'daily_max',6,'daily_min',0,
  'workdays', jsonb_build_array(0,1,2,3,4),'can_do_duty',true,'max_duties_per_week',3,'allow_overload',false,'is_active',true,
  'stage_ids', jsonb_build_array((select lower from ids),(select upper from ids)),
  'subject_ids', (select jsonb_agg(id) from public.subjects where code = 'ENG'))) $$,
  'مسؤول الجدولة يضيف معلمًا مشتركًا');
select is((select count(*)::int from public.teachers where employee_code = 'T-SHARED'), 1, 'المعلم المشترك سجل واحد');
select is((select count(*)::int from public.teacher_stage_assignments a join public.teachers t on t.id = a.teacher_id
           where t.employee_code = 'T-SHARED'), 2, 'مرتبط بالمرحلتين');
select is((select count(*)::int from public.teacher_subjects a join public.teachers t on t.id = a.teacher_id
           where t.employee_code = 'T-SHARED'), 2, 'مؤهل لمادة الإنجليزي في المرحلتين');

-- إسناد ثم إزالة المادة من المؤهلات: الإسناد يُفك ولا يُحذف
update public.class_subject_requirements set teacher_id = (select id from public.teachers where employee_code = 'T-SHARED')
 where id = (select r.id from public.class_subject_requirements r join public.subjects s on s.id = r.subject_id
             join public.classrooms c on c.id = r.classroom_id where s.code = 'ENG' and c.stage_id = (select upper from ids) limit 1);
select lives_ok($$ select public.save_teacher(jsonb_build_object(
  'id', (select id from public.teachers where employee_code = 'T-SHARED'),
  'employee_code','T-SHARED','full_name','مشترك','weekly_load_target',20,'weekly_load_max',24,'daily_max',6,'daily_min',0,
  'workdays', jsonb_build_array(0,1,2,3,4),'can_do_duty',true,'max_duties_per_week',3,'allow_overload',false,'is_active',true,
  'stage_ids', jsonb_build_array((select lower from ids)), 'subject_ids', '[]'::jsonb)) $$, 'تعديل المعلم وإزالة مرحلة');
select is((select count(*)::int from public.class_subject_requirements r join public.teachers t on t.id = r.teacher_id
           where t.employee_code = 'T-SHARED'), 0, 'الإسنادات غير الصالحة فُكَّت');

-- ------------------------------------------------ replace_periods
select throws_ok($$ select public.replace_periods((select id from public.timing_profiles where stage_id = (select lower from ids) and is_default),
  '[{"seq":1,"kind":"lesson","period_no":1,"label":"أ","start_time":"07:00","end_time":"08:00"},
    {"seq":2,"kind":"lesson","period_no":2,"label":"ب","start_time":"07:30","end_time":"08:30"}]'::jsonb) $$,
  '23P01', null, 'استبدال الأوقات يرفض التداخل');
select ok((select count(*) from public.periods p join public.timing_profiles tp on tp.id = p.timing_profile_id
           where tp.stage_id = (select lower from ids) and tp.is_default) > 7, 'الأوقات القديمة بقيت (العملية ذرية)');

-- ------------------------------------------------ import_data
select throws_ok($$ select public.import_data(jsonb_build_object('teachers', jsonb_build_array(jsonb_build_object(
  'employee_code','IMP-1','full_name','مستورد','stage_ids', jsonb_build_array((select lower from ids))))) ||
  jsonb_build_object('requirements', jsonb_build_array(jsonb_build_object('stage_id',(select lower from ids),
  'classroom_code','NOPE','subject_code','ENG','weekly_periods',1)))) $$,
  '23503', null, 'مرجع مفقود يُفشل الاستيراد كاملًا');
select is((select count(*)::int from public.teachers where employee_code = 'IMP-1'), 0, 'لا حفظ جزئي عند الفشل');

select lives_ok($$ select public.import_data(jsonb_build_object('teachers', jsonb_build_array(jsonb_build_object(
  'employee_code','IMP-1','full_name','مستورد','stage_ids', jsonb_build_array((select lower from ids)),
  'subjects', jsonb_build_array(jsonb_build_object('stage_id',(select lower from ids),'code','ENG')))))) $$, 'استيراد معلم جديد');
select lives_ok($$ select public.import_data(jsonb_build_object('teachers', jsonb_build_array(jsonb_build_object(
  'employee_code','IMP-1','specialization','محدث','stage_ids','[]'::jsonb)))) $$, 'تحديث بقيم فارغة');
select results_eq($$ select full_name, specialization from public.teachers where employee_code = 'IMP-1' $$,
  $$ values ('مستورد'::text, 'محدث'::text) $$, 'الفارغ يبقي القيمة الحالية');
select is((select count(*)::int from public.teacher_stage_assignments a join public.teachers t on t.id = a.teacher_id
           where t.employee_code = 'IMP-1'), 1, 'الاستيراد لا يزيل الربط بالمراحل');

select pg_temp.login('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.import_data('{}'::jsonb) $$, '42501', null, 'المشاهد لا يستورد');
select throws_ok($$ select public.save_teacher(jsonb_build_object('employee_code','X','full_name','X','weekly_load_target',1,'weekly_load_max',1,
  'daily_max',1,'daily_min',0,'workdays','[0]'::jsonb,'can_do_duty',true,'max_duties_per_week',0,'allow_overload',false,'is_active',true,
  'stage_ids','[]'::jsonb,'subject_ids','[]'::jsonb)) $$, '42501', null, 'المشاهد لا يضيف معلمين');

select * from finish();
rollback;
