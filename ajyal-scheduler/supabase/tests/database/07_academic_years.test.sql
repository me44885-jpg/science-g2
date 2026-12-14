-- اختبارات المرحلة السادسة: الأعوام الدراسية (إنشاء، نسخ الهيكل، تعيين الحالي، الصلاحيات)
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

delete from auth.users;
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'a@t.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 's@t.local', 'authenticated', 'authenticated');
update public.user_profiles set role_code = 'scheduler' where id = '22222222-2222-2222-2222-222222222222';

create or replace function pg_temp.login(p uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p::text, true);
end $$;
create or replace function pg_temp.su() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); end $$;

create temp table _t (k text primary key, v uuid);
grant all on _t to authenticated;
insert into _t select 'old', id from public.academic_years where is_current;
-- معلم حقيقي (غير تجريبي) مسند لمادة في فصل، ومعلم تجريبي في فصل آخر
insert into public.teachers (id, employee_code, full_name, is_demo) values ('bbbbbbbb-0000-0000-0000-000000000001', 'REAL1', 'معلم حقيقي', false);
insert into public.teacher_stage_assignments (teacher_id, stage_id)
select 'bbbbbbbb-0000-0000-0000-000000000001', c.stage_id from public.class_subject_requirements r join public.classrooms c on c.id = r.classroom_id
join public.stages s on s.id = c.stage_id where s.academic_year_id = (select v from _t where k='old') order by c.code, r.id limit 1;
insert into public.teacher_subjects (teacher_id, subject_id)
select 'bbbbbbbb-0000-0000-0000-000000000001', r.subject_id from public.class_subject_requirements r join public.classrooms c on c.id = r.classroom_id
join public.stages s on s.id = c.stage_id where s.academic_year_id = (select v from _t where k='old') order by c.code, r.id limit 1;
update public.class_subject_requirements set teacher_id = 'bbbbbbbb-0000-0000-0000-000000000001'
where id = (select r.id from public.class_subject_requirements r join public.classrooms c on c.id = r.classroom_id
            join public.stages s on s.id = c.stage_id where s.academic_year_id = (select v from _t where k='old')
            order by c.code, r.id limit 1);

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.create_academic_year('عام س', '2027-08-22', '2028-06-10') $$, '42501', null,
  'مسؤول الجدولة لا ينشئ عامًا دراسيًا');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.create_academic_year('عام خطأ', '2028-06-10', '2027-08-22') $$, '22023', null,
  'تاريخ النهاية قبل البداية مرفوض');
insert into _t select 'new', public.create_academic_year('1448/1449هـ', '2027-08-22', '2028-06-10', (select v from _t where k='old'), true);
select pg_temp.su();

select is((select count(*) from public.academic_years where is_current), 1::bigint, 'عام حالي واحد فقط');
select is((select id from public.academic_years where is_current), (select v from _t where k='new'), 'العام الجديد صار الحالي');
select is((select count(*) from public.stages where academic_year_id = (select v from _t where k='new')),
          (select count(*) from public.stages where academic_year_id = (select v from _t where k='old')), 'نُسخت المراحل');
select is((select count(*) from public.classrooms c join public.stages s on s.id = c.stage_id where s.academic_year_id = (select v from _t where k='new')),
          (select count(*) from public.classrooms c join public.stages s on s.id = c.stage_id where s.academic_year_id = (select v from _t where k='old')), 'نُسخت الفصول');
select is((select sum(weekly_periods) from public.class_subject_requirements r join public.classrooms c on c.id = r.classroom_id join public.stages s on s.id = c.stage_id where s.academic_year_id = (select v from _t where k='new')),
          (select sum(weekly_periods) from public.class_subject_requirements r join public.classrooms c on c.id = r.classroom_id join public.stages s on s.id = c.stage_id where s.academic_year_id = (select v from _t where k='old')), 'نُسخت الأنصبة بالحصص نفسها');
select is((select count(*) from public.periods p join public.timing_profiles t on t.id = p.timing_profile_id join public.stages s on s.id = t.stage_id where s.academic_year_id = (select v from _t where k='new')),
          (select count(*) from public.periods p join public.timing_profiles t on t.id = p.timing_profile_id join public.stages s on s.id = t.stage_id where s.academic_year_id = (select v from _t where k='old')), 'نُسخت أوقات الحصص');
select is((select count(*) from public.class_subject_requirements r join public.classrooms c on c.id = r.classroom_id join public.stages s on s.id = c.stage_id
           where s.academic_year_id = (select v from _t where k='new') and r.teacher_id is not null), 1::bigint,
  'يبقى إسناد المعلم الحقيقي فقط، وإسنادات المعلمين التجريبيين تُفرَّغ');
select is((select count(*) from public.teacher_stage_assignments a join public.stages s on s.id = a.stage_id
           where s.academic_year_id = (select v from _t where k='new') and a.teacher_id = 'bbbbbbbb-0000-0000-0000-000000000001'), 1::bigint,
  'رابط المعلم الحقيقي بالمرحلة نُقل للعام الجديد');
select is((select count(*) from public.scheduling_rules where academic_year_id = (select v from _t where k='new')),
          (select count(*) from public.scheduling_rules where academic_year_id = (select v from _t where k='old')), 'نُسخت قواعد الجدولة');
select is((select count(*) from public.schedule_versions where academic_year_id = (select v from _t where k='new')), 0::bigint,
  'الجداول لا تُنسخ؛ تبقى في عامها');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.set_current_year((select v from _t where k='old')) $$, 'المدير يعيد تعيين العام السابق حاليًا');
select pg_temp.su();
select is((select id from public.academic_years where is_current), (select v from _t where k='old'), 'العام السابق صار الحالي');

select * from finish();
rollback;
