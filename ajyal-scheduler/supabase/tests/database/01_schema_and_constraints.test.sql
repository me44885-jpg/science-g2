-- اختبارات المخطط والقيود ودالة كشف التعارض (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ------------------------------------------------------------- البيانات التجريبية
select is((select count(*)::int from public.classrooms), 33, 'عدد الفصول 33 (15 أولية + 18 عليا)');
select is((select count(*)::int from public.v_classroom_load where required_periods <> 35), 0,
          'كل فصل يحتاج 35 حصة أسبوعيًا');
select is((select count(*)::int from public.v_lesson_slots where is_default), 70,
          'خانات الحصص الافتراضية: 2 مرحلة × 5 أيام × 7 حصص');

-- المعلم المشترك سجل واحد مرتبط بمرحلتين
select is((select count(*)::int from public.teachers where employee_code = 'DEMO-001'), 1,
          'المعلم المشترك مسجل مرة واحدة');
select is((select count(*)::int from public.teacher_stage_assignments tsa
            join public.teachers t on t.id = tsa.teacher_id where t.employee_code = 'DEMO-001'), 2,
          'المعلم المشترك مرتبط بمرحلتين');
select is((select assigned_periods from public.v_teacher_loads v join public.teachers t on t.id = v.teacher_id
            where t.employee_code = 'DEMO-001'), 23, 'نصاب المعلم المشترك محسوب عبر المرحلتين (15 + 8)');

-- ------------------------------------------------------------- القيود
select throws_ok($$
  insert into public.periods (timing_profile_id, seq, kind, period_no, label, start_time, end_time)
  select id, 99, 'lesson', 9, 'متداخلة', '07:30', '07:50' from public.timing_profiles
   where name = 'التوقيت الشتوي' limit 1 $$,
  '23P01', null, 'منع فترتين متداخلتين في اليوم نفسه');

select throws_ok($$
  update public.class_subject_requirements r set teacher_id = (
    select t.id from public.teachers t where t.specialization = 'تربية فنية' limit 1)
  where r.id = (select r2.id from public.class_subject_requirements r2
                 join public.subjects s on s.id = r2.subject_id where s.code = 'MTH' limit 1) $$,
  '23514', 'المعلم غير مؤهل لتدريس هذه المادة', 'منع إسناد مادة لمعلم غير مؤهل');

select throws_ok($$
  insert into public.subjects (stage_id, code, name, default_weekly_periods, double_periods_per_week)
  select id, 'BAD', 'خاطئة', 2, 2 from public.stages limit 1 $$,
  '23514', null, 'الحصص المتصلة لا تتجاوز نصف الحصص');

-- ------------------------------------------------------------- كشف التعارض بالوقت الفعلي
create temp table ctx as
select
  (select id from public.teachers where employee_code = 'DEMO-001') as conv,
  (select id from public.classrooms where name = 'أول/أ') as c_low,
  (select id from public.classrooms where name = 'رابع/أ') as c_up,
  (select s.id from public.subjects s join public.stages st on st.id = s.stage_id
    where s.code = 'CON' and st.code = 'primary_lower') as s_low,
  (select s.id from public.subjects s join public.stages st on st.id = s.stage_id
    where s.code = 'CON' and st.code = 'primary_upper') as s_up,
  (select id from public.academic_years where is_current) as year;

insert into public.schedule_versions (id, academic_year_id, name)
select '00000000-0000-0000-0000-0000000000a1'::uuid, year, 'اختبار' from ctx;

-- الأولية الحصة 3 (9:10–9:55) مقابل العليا الحصة 4 (10:05–10:55): لا تعارض
insert into public.schedule_entries (version_id, classroom_id, subject_id, teacher_id, weekday, period_no)
select '00000000-0000-0000-0000-0000000000a1'::uuid, c_low, s_low, conv, 0, 3 from ctx union all
select '00000000-0000-0000-0000-0000000000a1'::uuid, c_up,  s_up,  conv, 0, 4 from ctx;
select is((select count(*)::int from app.version_conflicts('00000000-0000-0000-0000-0000000000a1')
            where code = 'teacher_overlap'), 0, 'حصتان متتاليتان في مرحلتين دون تداخل زمني: لا تعارض');

-- الأولية الحصة 3 (9:10–9:55) مقابل العليا الحصة 3 (8:45–9:35): تداخل رغم اختلاف المرحلة
update public.schedule_entries set period_no = 3
 where version_id = '00000000-0000-0000-0000-0000000000a1' and classroom_id = (select c_up from ctx);
select is((select count(*)::int from app.version_conflicts('00000000-0000-0000-0000-0000000000a1')
            where code = 'teacher_overlap'), 1, 'تداخل زمني للمعلم المشترك عبر المرحلتين يُكشف');

-- الأولية الحصة 4 (9:55–10:40) مقابل العليا الحصة 4 (10:05–10:55): الرقم نفسه والتداخل جزئي
update public.schedule_entries set period_no = 4
 where version_id = '00000000-0000-0000-0000-0000000000a1';
select is((select count(*)::int from app.version_conflicts('00000000-0000-0000-0000-0000000000a1')
            where code = 'teacher_overlap'), 1, 'تداخل جزئي في الدقائق يُكشف');

-- الأولية الحصة 2 (8:00–8:45) والعليا الحصة 3 (8:45–9:35): متلاصقتان بلا تداخل
update public.schedule_entries set period_no = 2
 where version_id = '00000000-0000-0000-0000-0000000000a1' and classroom_id = (select c_low from ctx);
update public.schedule_entries set period_no = 3
 where version_id = '00000000-0000-0000-0000-0000000000a1' and classroom_id = (select c_up from ctx);
select is((select count(*)::int from app.version_conflicts('00000000-0000-0000-0000-0000000000a1')
            where code = 'teacher_overlap'), 0, 'حصتان متلاصقتان دون تداخل: لا تعارض');

-- وقت الانتقال بين المراحل (10 دقائق) يجعل المتلاصقتين متعارضتين
update public.stages set transition_minutes = 10 where code = 'primary_upper';
select is((select count(*)::int from app.version_conflicts('00000000-0000-0000-0000-0000000000a1')
            where code = 'teacher_overlap'), 1, 'وقت الانتقال بين المراحل يُحتسب');
update public.stages set transition_minutes = 0;

-- حصة في وقت الفسحة غير موجودة كحصة (رقم 9)
insert into public.schedule_entries (version_id, classroom_id, subject_id, teacher_id, weekday, period_no)
select '00000000-0000-0000-0000-0000000000a1'::uuid, c_low, s_low, conv, 1, 9 from ctx;
select is((select count(*)::int from app.version_conflicts('00000000-0000-0000-0000-0000000000a1')
            where code = 'not_a_lesson_slot'), 1, 'الحصة خارج خانات الحصص تُكشف');
delete from public.schedule_entries where version_id = '00000000-0000-0000-0000-0000000000a1' and period_no = 9;

-- الغرفة المشتركة (المسبح) بين المرحلتين
update public.schedule_entries e set room_id = (select id from public.rooms where room_type = 'pool'),
       period_no = case when e.classroom_id = (select c_low from ctx) then 3 else 3 end
 where version_id = '00000000-0000-0000-0000-0000000000a1';
select ok((select count(*) from app.version_conflicts('00000000-0000-0000-0000-0000000000a1')
            where code = 'room_overlap') = 1, 'تعارض الغرفة عبر المرحلتين يُكشف');

-- مناوبة الفسحة في الأولية (8:45–9:10، الحضور 8:40) مع حصة العليا الثالثة (8:45–9:35)
insert into public.duty_assignments (version_id, duty_requirement_id, teacher_id, weekday)
select '00000000-0000-0000-0000-0000000000a1'::uuid, r.id, (select conv from ctx), 0
from public.duty_requirements r join public.duty_periods p on p.id = r.duty_period_id
join public.stages st on st.id = p.stage_id
where p.kind = 'break' and st.code = 'primary_lower' limit 1;
select ok((select count(*) from app.version_conflicts('00000000-0000-0000-0000-0000000000a1')
            where code = 'duty_lesson_overlap') >= 1, 'تعارض المناوبة مع حصة في مرحلة أخرى يُكشف');
select ok((select count(*) from app.version_conflicts('00000000-0000-0000-0000-0000000000a1')
            where code = 'duty_adjacent_busy') >= 1, 'مناوب الفسحة غير المتفرغ في الحصة المجاورة يُكشف');

-- ------------------------------------------------------------- الاعتماد والتجميد
select throws_ok($$ update public.schedule_versions set status = 'approved'
                     where id = '00000000-0000-0000-0000-0000000000a1' $$,
  '23514', 'لا يمكن اعتماد جدول يحتوي على تعارضات إلزامية', 'منع اعتماد جدول به تعارضات');

delete from public.duty_assignments where version_id = '00000000-0000-0000-0000-0000000000a1';
delete from public.schedule_entries where version_id = '00000000-0000-0000-0000-0000000000a1'
   and classroom_id = (select c_up from ctx);
select lives_ok($$ update public.schedule_versions set status = 'approved'
                    where id = '00000000-0000-0000-0000-0000000000a1' $$, 'اعتماد جدول سليم');
select throws_ok($$ update public.schedule_entries set period_no = 5
                     where version_id = '00000000-0000-0000-0000-0000000000a1' $$,
  '42501', null, 'الإصدار المعتمد لا يُعدّل');

-- ------------------------------------------------------------- السجل والإحصاءات
select ok((select count(*) from public.audit_logs where table_name = 'schedule_versions'
            and action = 'UPDATE') >= 1, 'سجل العمليات يسجل الاعتماد');
select is((app.dashboard_stats((select year from ctx))->>'classrooms')::int, 33, 'إحصاءات لوحة التحكم');
select is((app.dashboard_stats((select year from ctx))->>'shared_teachers')::int, 4, 'عدد المعلمين المشتركين');

select * from finish();
rollback;
