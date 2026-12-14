-- اختبارات المرحلة الرابعة: التعديل اليدوي والنسخ والاعتماد وحماية الإصدارات
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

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
create or replace function pg_temp.su() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); end $$;

-- إصدار مسودة صغير: حصتان للمادة نفسها في فصل، وحصة للمعلم نفسه في فصل آخر
create temp table f as
select r.classroom_id as c1, r.subject_id as s, r.teacher_id as t,
       (select r2.classroom_id from public.class_subject_requirements r2
         where r2.subject_id = r.subject_id and r2.classroom_id <> r.classroom_id limit 1) as c2,
       (select id from public.academic_years where is_current) as yr
from public.class_subject_requirements r join public.subjects sj on sj.id = r.subject_id
where r.teacher_id is not null and r.weekly_periods >= 3 and sj.double_periods_per_week = 0 and sj.allow_last_period
order by r.id limit 1;
grant select on f to authenticated;

delete from public.schedule_versions;
insert into public.schedule_versions (id, academic_year_id, name, kind) select 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, yr, 'اختبار التعديل', 'regular' from f;
insert into public.schedule_entries (id, version_id, classroom_id, subject_id, teacher_id, weekday, period_no)
select 'eeeeeeee-0000-0000-0000-000000000001'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, c1, s, t, 0, 1 from f union all
select 'eeeeeeee-0000-0000-0000-000000000002'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, c1, s, t, 1, 1 from f union all
select 'eeeeeeee-0000-0000-0000-000000000003'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, c2, s, t, 2, 3 from f;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.version_conflicts('aaaaaaaa-0000-0000-0000-000000000001'::uuid) where not overridden), 0, 'الإصدار التجريبي بلا تعارضات');

-- (1) فحص فقط: لا يتغير شيء
select is(public.apply_schedule_change('aaaaaaaa-0000-0000-0000-000000000001'::uuid, jsonb_build_array(jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000001'::uuid,'weekday',3,'period_no',4)), null, true)->>'applied',
          'false', 'الفحص المسبق (dry run) لا يطبّق التغيير');
select is((select weekday::int from public.schedule_entries where id = 'eeeeeeee-0000-0000-0000-000000000001'::uuid), 0, '... والحصة في مكانها');

-- (2) نقل سليم
select is(public.apply_schedule_change('aaaaaaaa-0000-0000-0000-000000000001'::uuid, jsonb_build_array(jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000001'::uuid,'weekday',3,'period_no',4)))->>'applied',
          'true', 'نقل حصة إلى خانة فارغة دون تعارض يُطبَّق');
select is((select weekday::int * 10 + period_no from public.schedule_entries where id = 'eeeeeeee-0000-0000-0000-000000000001'::uuid), 34, '... والحصة في موضعها الجديد');
select is((select count(*)::int from public.schedule_change_log where version_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid and action = 'move'
           and before->'entries'->0->>'weekday' = '0' and after->'entries'->0->>'weekday' = '3'), 1, 'يُسجَّل النقل بقيمه قبل وبعد');

-- (3) تبديل حصتين في الفصل نفسه (القيد الفريد مؤجل داخل المعاملة)
select is(public.apply_schedule_change('aaaaaaaa-0000-0000-0000-000000000001'::uuid, jsonb_build_array(
            jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000001'::uuid,'weekday',1,'period_no',1),
            jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000002'::uuid,'weekday',3,'period_no',4)), null, false, 'swap')->>'applied',
          'true', 'تبديل حصتين في الفصل نفسه يُطبَّق ذريًا');

-- (4) نقل حصة فوق حصة أخرى للفصل دون تبديل مرفوض برسالة عربية
select throws_ok(format('select public.apply_schedule_change(%L, %L)', 'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
                 jsonb_build_array(jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000001'::uuid,'weekday',3,'period_no',4))),
                 '23505', 'الفصل لديه حصة أخرى في هذا الوقت؛ انقلها بالتبديل', 'منع وجود حصتين للفصل في الوقت نفسه');

-- (5) تعارض المعلم: لا يُطبَّق دون تجاوز، وتُعاد التعارضات
create temp table r5 as select public.apply_schedule_change('aaaaaaaa-0000-0000-0000-000000000001'::uuid,
  jsonb_build_array(jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000001'::uuid,'weekday',2,'period_no',3))) as r;
grant select on r5 to authenticated;
select is((select r->>'applied' from r5), 'false', 'نقل يسبب تعارض المعلم لا يُطبَّق');
select ok((select jsonb_array_length(r->'conflicts') > 0 from r5), '... وتُعاد قائمة التعارضات الجديدة');
select is((select r->>'can_override' from r5), 'false', '... ومسؤول الجدولة لا يملك التجاوز');
select is((select weekday::int from public.schedule_entries where id = 'eeeeeeee-0000-0000-0000-000000000001'::uuid), 1, '... والحصة لم تتحرك');

-- (6) مسؤول الجدولة مع سبب: ما زال مرفوضًا
select is(public.apply_schedule_change('aaaaaaaa-0000-0000-0000-000000000001'::uuid, jsonb_build_array(jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000001'::uuid,'weekday',2,'period_no',3)),
          'سبب مكتوب')->>'applied', 'false', 'السبب وحده لا يكفي دون صلاحية التجاوز');

-- (7) المدير مع سبب: يُطبَّق ويُعلَّم تجاوزًا ويُسجَّل
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select is(public.apply_schedule_change('aaaaaaaa-0000-0000-0000-000000000001'::uuid, jsonb_build_array(jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000001'::uuid,'weekday',2,'period_no',3)),
          'اتفاق مؤقت مع المعلم')->>'applied', 'true', 'المدير يطبّق التغيير بتجاوز إداري مسبب');
select is((select is_override::text || '|' || override_reason from public.schedule_entries where id = 'eeeeeeee-0000-0000-0000-000000000001'::uuid),
          'true|اتفاق مؤقت مع المعلم', '... وتُعلَّم الحصة تجاوزًا مع السبب');
select is((select count(*)::int from public.schedule_change_log where version_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid and override_reason = 'اتفاق مؤقت مع المعلم'), 1,
          '... ويُسجَّل التجاوز في سجل التغييرات');
select is((select count(*)::int from public.version_conflicts('aaaaaaaa-0000-0000-0000-000000000001'::uuid) where not overridden), 0, '... والتعارض محسوب كتجاوز لا كتعارض مفتوح');

-- (8) المشاهد لا يعدّل
select pg_temp.login('33333333-3333-3333-3333-333333333333');
select throws_ok(format('select public.apply_schedule_change(%L, %L)', 'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
                 jsonb_build_array(jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000002'::uuid,'weekday',4,'period_no',5))),
                 '42501', null, 'المشاهد لا يستطيع تعديل الجداول');

-- (9) النسخ والاعتماد
select pg_temp.login('22222222-2222-2222-2222-222222222222');
create temp table cp as select public.copy_version('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'نسخة معدلة', 'revised') as id;
grant select on cp to authenticated;
select is((select count(*)::int from public.schedule_entries where version_id = (select id from cp)), 3, 'النسخة تحمل كل الحصص');
select is((select parent_version_id from public.schedule_versions where id = (select id from cp)), 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, '... وترتبط بالأصل');
select throws_ok(format('select public.approve_version(%L)', 'aaaaaaaa-0000-0000-0000-000000000001'::uuid), '42501', null, 'مسؤول الجدولة لا يعتمد');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.approve_version(%L)', 'aaaaaaaa-0000-0000-0000-000000000001'::uuid), 'المدير يعتمد جدولًا بلا تعارضات مفتوحة');
select throws_ok(format('select public.apply_schedule_change(%L, %L)', 'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
                 jsonb_build_array(jsonb_build_object('op','move','id','eeeeeeee-0000-0000-0000-000000000002'::uuid,'weekday',4,'period_no',5))),
                 '42501', null, 'الجدول المعتمد لا يُعدَّل');
select throws_ok(format('update public.schedule_versions set status = %L where id = %L', 'draft', 'aaaaaaaa-0000-0000-0000-000000000001'::uuid),
                 '42501', null, 'المعتمد لا يعود مسودة');
select throws_ok(format('delete from public.schedule_versions where id = %L', 'aaaaaaaa-0000-0000-0000-000000000001'::uuid),
                 '42501', null, 'المعتمد لا يُحذف');

-- اعتماد إصدار آخر من النوع نفسه يؤرشف السابق
create temp table cp2 as select public.copy_version('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'الجدول البديل', 'regular') as id;
select is((public.approve_version((select id from cp2)))->>'archived', '1', 'اعتماد إصدار جديد يؤرشف المعتمد السابق من النوع نفسه');
select is((select status from public.schedule_versions where id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid), 'archived', '... والسابق محفوظ مؤرشفًا');

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok(format('update public.schedule_versions set status = %L where id = %L', 'archived', (select id from cp2)),
                 '42501', null, 'أرشفة الجدول المعتمد للمدير فقط');
select lives_ok(format('delete from public.schedule_versions where id = %L', (select id from cp)), 'حذف المسودة مسموح');

select * from finish();
rollback;
