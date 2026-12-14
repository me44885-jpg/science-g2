-- =====================================================================
-- تنويع أوقات المادة خلال الأسبوع
-- قيد تفضيلي جديد: لا تُثبَّت المادة في رقم الحصة نفسه كل يوم، وتتوزع حصصها بين بداية اليوم
-- ووسطه وآخره. ويُعطَّل افتراضيًا قيد «حصص معلم الفصل في بداية اليوم» لأنه يثبّت مادة معلم
-- الفصل في الحصة الأولى يوميًا (يمكن تفعيله من صفحة إنشاء الجدول).
-- =====================================================================
insert into public.scheduling_rules (school_id, academic_year_id, code, name, is_hard, is_enabled, weight, params)
select distinct r.school_id, r.academic_year_id, 'vary_subject_periods',
       'تنويع أوقات المادة خلال الأسبوع (بداية اليوم ووسطه وآخره)', false, true, 6, '{}'::jsonb
from public.scheduling_rules r
where not exists (select 1 from public.scheduling_rules x
                  where x.academic_year_id = r.academic_year_id and x.code = 'vary_subject_periods');

update public.scheduling_rules set is_enabled = false where code = 'homeroom_early';
