import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getProfile } from "@/lib/auth";
import { getClassrooms, getStages, getSubjects } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { WEEKDAYS, fmtTime } from "@/lib/utils";
import { AddAvailability, AddPreference, DelAvailability, DelPreference } from "./detail-client";
import { PREF_KINDS } from "@/lib/labels";

export default async function TeacherPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await getProfile();
  const supabase = await createClient();
  const [{ data: t }, stages, subjects, classrooms] = await Promise.all([
    supabase.from("teachers").select("*, teacher_stage_assignments(stage_id), teacher_subjects(subject_id)").eq("id", id).maybeSingle(),
    getStages(), getSubjects(), getClassrooms(),
  ]);
  if (!t) notFound();
  const internal = profile.role_code !== "viewer";
  const [{ data: avail }, { data: prefs }, { data: reqs }] = await Promise.all([
    internal ? supabase.from("teacher_availability").select("*").eq("teacher_id", id).order("weekday").order("start_time") : Promise.resolve({ data: [] }),
    internal ? supabase.from("teacher_preferences").select("*").eq("teacher_id", id).order("created_at") : Promise.resolve({ data: [] }),
    supabase.from("class_subject_requirements").select("classroom_id, subject_id, weekly_periods, double_periods").eq("teacher_id", id),
  ]);
  const subj = new Map(subjects.map((s) => [s.id, s]));
  const cls = new Map(classrooms.map((c) => [c.id, c]));
  const st = new Map(stages.map((s) => [s.id, s]));
  const assigned = (reqs ?? []).reduce((a, r) => a + r.weekly_periods, 0);
  // تجميع الإسناد حسب المرحلة
  const byStage = new Map<string, number>();
  for (const r of reqs ?? []) { const c = cls.get(r.classroom_id); if (c) byStage.set(c.stage_id, (byStage.get(c.stage_id) ?? 0) + r.weekly_periods); }
  const dutyStage = t.duty_stage_override_id ?? [...byStage.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="no-print w-fit"><Link href="/teachers"><ArrowRight /> المعلمون</Link></Button>
      <PageHeader title={t.full_name} description={`${t.specialization ?? "—"} · الرقم ${t.employee_code}`} />
      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">المسند / المستهدف</p>
          <p className="tabular mt-1 text-2xl font-bold">{assigned} / {t.weekly_load_target}</p>
          <p className="text-xs text-muted-foreground">الحد الأعلى {t.weekly_load_max}{t.allow_overload ? " · تجاوز معتمد" : ""}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">الحصص اليومية</p>
          <p className="tabular mt-1 text-2xl font-bold">من {t.daily_min} إلى {t.daily_max}</p>
          <p className="text-xs text-muted-foreground">أيام العمل: {t.workdays.map((d: number) => WEEKDAYS[d]).join("، ")}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">المراحل</p>
          <div className="mt-2 flex flex-wrap gap-1">{t.teacher_stage_assignments.map((a: { stage_id: string }) => (
            <Badge key={a.stage_id} variant="navy">{st.get(a.stage_id)?.name} · {byStage.get(a.stage_id) ?? 0} حصة</Badge>))}</div></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">المناوبات</p>
          <p className="mt-1 font-bold">{t.can_do_duty ? `حتى ${t.max_duties_per_week} أسبوعيًا` : "لا يشارك"}</p>
          <p className="text-xs text-muted-foreground">مرحلة المناوبة: {dutyStage ? st.get(dutyStage)?.name : "—"}{t.duty_stage_override_id ? " (يدوي)" : " (تلقائي)"}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>الحصص المسندة</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>الفصل</TH><TH>المادة</TH><TH className="text-center">حصص/أسبوع</TH><TH className="text-center">متصلة</TH></TR></THead>
            <TBody>
              {(reqs ?? []).sort((a, b) => classrooms.indexOf(cls.get(a.classroom_id)!) - classrooms.indexOf(cls.get(b.classroom_id)!)).map((r) => (
                <TR key={r.classroom_id + r.subject_id}>
                  <TD>{cls.get(r.classroom_id)?.name}</TD>
                  <TD><span className="me-2 inline-block size-2 rounded-full" style={{ background: subj.get(r.subject_id)?.color }} />{subj.get(r.subject_id)?.name}</TD>
                  <TD className="tabular text-center">{r.weekly_periods}</TD>
                  <TD className="tabular text-center">{r.double_periods || "—"}</TD>
                </TR>))}
              {!reqs?.length ? <TR><TD colSpan={4} className="p-6 text-center text-muted-foreground">لا توجد حصص مسندة — أسندها من صفحة «الأنصبة والإسناد»</TD></TR> : null}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      {internal ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between"><CardTitle>أوقات عدم التوفر</CardTitle>
              {profile.can_write ? <AddAvailability teacherId={id} /> : null}</CardHeader>
            <CardContent className="p-0">
              <Table><TBody>
                {(avail ?? []).map((a) => (
                  <TR key={a.id}>
                    <TD className="font-medium">{WEEKDAYS[a.weekday]}</TD>
                    <TD className="tabular" dir="ltr">{fmtTime(a.start_time)} – {fmtTime(a.end_time)}</TD>
                    <TD>{a.is_hard ? <Badge variant="destructive">إلزامي</Badge> : <Badge variant="warning">تفضيل</Badge>}</TD>
                    <TD className="text-muted-foreground">{a.reason ?? ""}</TD>
                    <TD>{profile.can_write ? <DelAvailability id={a.id} /> : null}</TD>
                  </TR>))}
                {!avail?.length ? <TR><TD className="p-6 text-center text-muted-foreground">متاح في كل أوقات الدوام</TD></TR> : null}
              </TBody></Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between"><CardTitle>تفضيلات الجدول</CardTitle>
              {profile.can_write ? <AddPreference teacherId={id} /> : null}</CardHeader>
            <CardContent className="p-0">
              <Table><TBody>
                {(prefs ?? []).map((p) => {
                  const v = p.value as { weekday?: number; period_no?: number };
                  return (
                    <TR key={p.id}>
                      <TD className="font-medium">{PREF_KINDS.find((k) => k.value === p.kind)?.label}
                        {v.weekday !== undefined ? ` — ${WEEKDAYS[v.weekday]}` : ""}{v.period_no ? ` — الحصة ${v.period_no}` : ""}</TD>
                      <TD className="tabular">الأهمية {p.weight}</TD>
                      <TD>{profile.can_write ? <DelPreference id={p.id} /> : null}</TD>
                    </TR>);
                })}
                {!prefs?.length ? <TR><TD className="p-6 text-center text-muted-foreground">لا توجد تفضيلات</TD></TR> : null}
              </TBody></Table>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </>
  );
}
