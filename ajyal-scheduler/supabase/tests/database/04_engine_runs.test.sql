-- اختبارات المرحلة الثالثة: حفظ نتيجة المحرك (save_run_result)
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

delete from public.audit_logs;
delete from auth.users;
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'a@t.local', 'authenticated', 'authenticated');
insert into auth.users (id, email, aud, role) values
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

-- احتياج وفصل آخر للمادة نفسها بالمعلم نفسه (لصنع تعارض)، ومناوبة لمعلم آخر
create temp table f as
select r.classroom_id as c1, r.subject_id as s, r.teacher_id as t,
       (select r2.classroom_id from public.class_subject_requirements r2 join public.classrooms c2 on c2.id = r2.classroom_id
         where r2.subject_id = r.subject_id and r2.classroom_id <> r.classroom_id limit 1) as c2,
       (select dr.id from public.duty_requirements dr join public.duty_periods dp on dp.id = dr.duty_period_id
         where dp.kind = 'start_of_day' limit 1) as duty,
       (select id from public.teachers where id <> r.teacher_id and can_do_duty order by employee_code limit 1) as dt,
       (select id from public.academic_years where is_current) as yr
from public.class_subject_requirements r where r.teacher_id is not null and r.weekly_periods >= 3 order by r.id limit 1;
grant select on f to authenticated;

create or replace function pg_temp.payload(p_status text, p_conflict boolean) returns jsonb language sql as $$
  select jsonb_build_object(
    'status', p_status,
    'entries', case when p_status = 'infeasible' then '[]'::jsonb else jsonb_build_array(
      jsonb_build_object('classroom_id', c1, 'subject_id', s, 'teacher_id', t, 'weekday', 0, 'period_no', 1, 'block', 'b1'),
      jsonb_build_object('classroom_id', c1, 'subject_id', s, 'teacher_id', t, 'weekday', 0, 'period_no', 2, 'block', 'b1'),
      jsonb_build_object('classroom_id', case when p_conflict then c2 else c1 end, 'subject_id', s, 'teacher_id', t,
                         'weekday', case when p_conflict then 0 else 1 end, 'period_no', 1)) end,
    'duties', case when p_status = 'infeasible' then '[]'::jsonb
                   else jsonb_build_array(jsonb_build_object('duty_requirement_id', duty, 'teacher_id', dt, 'weekday', 2)) end,
    'issues', jsonb_build_array(jsonb_build_object('severity', case when p_status = 'infeasible' then 'hard' else 'soft' end,
                                'code', 'x', 'message', 'ملاحظة', 'suggestion', 'اقتراح', 'details', '{}'::jsonb)),
    'fairness', jsonb_build_object('overall', 88.5),
    'stats', jsonb_build_object('objective', 12, 'seconds', 3))
  from f
$$;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
insert into public.schedule_runs (id, academic_year_id, status, params, input_snapshot)
select '00000000-0000-0000-0000-0000000000a1', yr, 'running', '{"version_name":"تجربة"}', '{"big":"snapshot"}' from f;
insert into public.schedule_runs (id, academic_year_id, status) select '00000000-0000-0000-0000-0000000000a2', yr, 'running' from f;
insert into public.schedule_runs (id, academic_year_id, status) select '00000000-0000-0000-0000-0000000000a3', yr, 'running' from f;

-- تحديث التقدم لا يُسجَّل في سجل العمليات، ولقطة البيانات لا تُنسخ إليه
update public.schedule_runs set progress = 40, progress_message = 'حل رقم 3' where id = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.audit_logs where row_id = '00000000-0000-0000-0000-0000000000a1'), 1, 'تحديث التقدم لا يُسجَّل (الإنشاء فقط)');
select ok((select not (new_data ? 'input_snapshot') from public.audit_logs where row_id = '00000000-0000-0000-0000-0000000000a1'), 'لقطة البيانات لا تُنسخ إلى السجل');

-- المشاهد لا يحفظ
select pg_temp.login('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.save_run_result('00000000-0000-0000-0000-0000000000a1', pg_temp.payload('complete', false)) $$,
  '42501', null, 'المشاهد لا يحفظ نتيجة');

-- الحل الصحيح
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select is((public.save_run_result('00000000-0000-0000-0000-0000000000a1', pg_temp.payload('complete_with_warnings', false)))->>'status',
  'complete_with_warnings', 'حفظ حل مكتمل');
select is((select status from public.schedule_runs where id = '00000000-0000-0000-0000-0000000000a1'), 'complete_with_warnings', 'حالة التشغيل');
select is((select count(*)::int from public.schedule_versions where run_id = '00000000-0000-0000-0000-0000000000a1' and status = 'draft' and name = 'تجربة'),
  1, 'أُنشئ إصدار مسودة باسم المستخدم');
select is((select count(*)::int from public.schedule_entries e join public.schedule_runs r on r.version_id = e.version_id
           where r.id = '00000000-0000-0000-0000-0000000000a1'), 3, 'الحصص الثلاث');
select is((select count(distinct block_id)::int from public.schedule_entries e join public.schedule_runs r on r.version_id = e.version_id
           where r.id = '00000000-0000-0000-0000-0000000000a1' and block_id is not null), 1, 'الحصتان المتصلتان بمعرّف كتلة واحد');
select is((select count(*)::int from public.duty_assignments d join public.schedule_runs r on r.version_id = d.version_id
           where r.id = '00000000-0000-0000-0000-0000000000a1'), 1, 'المناوبة');
select is((select fairness_score from public.schedule_runs where id = '00000000-0000-0000-0000-0000000000a1'), 88.5::double precision, 'درجة العدالة');
select is((select count(*)::int from public.schedule_issues where run_id = '00000000-0000-0000-0000-0000000000a1'), 1, 'الملاحظات محفوظة');

-- طلب ثانٍ متزامن: لا إصدار مكرر
select ok((public.save_run_result('00000000-0000-0000-0000-0000000000a1', pg_temp.payload('complete', false)))->>'already' = 'true', 'الحفظ مرة واحدة فقط');
select is((select count(*)::int from public.schedule_versions where run_id = '00000000-0000-0000-0000-0000000000a1'), 1, 'لا إصدار مكرر');

-- نتيجة فيها تعارض إلزامي (المعلم في فصلين بالوقت نفسه): ترفضها قاعدة البيانات
select is((public.save_run_result('00000000-0000-0000-0000-0000000000a2', pg_temp.payload('complete', true)))->>'status', 'failed',
  'رفض جدول فيه تعارض');
select is((select count(*)::int from public.schedule_versions where run_id = '00000000-0000-0000-0000-0000000000a2'), 0, 'لم يُحفظ أي إصدار أو حصة');
select ok((select error like 'رفضت قاعدة البيانات الجدول%' from public.schedule_runs where id = '00000000-0000-0000-0000-0000000000a2'), 'سبب الرفض مسجل');

-- الاستحالة: الأسباب فقط دون إصدار
select is((public.save_run_result('00000000-0000-0000-0000-0000000000a3', pg_temp.payload('infeasible', false)))->>'version_id', null,
  'الاستحالة لا تنشئ إصدارًا');

select * from finish();
rollback;
