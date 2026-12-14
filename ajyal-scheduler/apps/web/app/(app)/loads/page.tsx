import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { StageTabs } from "@/components/layout/stage-tabs";
import { StatCard } from "@/components/dashboard/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getProfile } from "@/lib/auth";
import { getClassrooms, getStages, getSubjects, getTeachers } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { BookOpen, CircleAlert, Scale, Users } from "lucide-react";
import { RequirementsEditor } from "./requirements-editor";

export default async function LoadsPage({ searchParams }: { searchParams: Promise<{ stage?: string; subject?: string }> }) {
  const [profile, stages, subjects, classrooms, teachers, sp] = await Promise.all([
    getProfile(), getStages(), getSubjects(), getClassrooms(), getTeachers(), searchParams]);
  const stage = stages.find((s) => s.id === sp.stage) ?? stages[0];
  if (!stage) return <PageHeader title="الأنصبة والإسناد" description="أضف مرحلة أولًا" />;
  const supabase = await createClient();
  const stageClasses = classrooms.filter((c) => c.stage_id === stage.id);
  const stageSubjects = subjects.filter((s) => s.stage_id === stage.id);
  const [{ data: reqs }, { data: loads }] = await Promise.all([
    supabase.from("class_subject_requirements").select("classroom_id, subject_id, weekly_periods, double_periods, teacher_id")
      .in("classroom_id", stageClasses.map((c) => c.id)),
    supabase.from("v_teacher_loads").select("teacher_id, assigned_periods"),
  ]);
  const loadMap = new Map((loads ?? []).map((l) => [l.teacher_id!, l.assigned_periods ?? 0]));
  const subject = stageSubjects.find((s) => s.id === sp.subject) ?? stageSubjects[0];
  const R = reqs ?? [];

  const total = R.reduce((a, r) => a + r.weekly_periods, 0);
  const unassigned = R.filter((r) => !r.teacher_id).reduce((a, r) => a + r.weekly_periods, 0);
  const stageTeachers = teachers.filter((t) => t.is_active && t.teacher_stage_assignments.some((a) => a.stage_id === stage.id));
  const inStage = new Map<string, number>();
  for (const r of R) if (r.teacher_id) inStage.set(r.teacher_id, (inStage.get(r.teacher_id) ?? 0) + r.weekly_periods);
  const under = stageTeachers.filter((t) => (loadMap.get(t.id) ?? 0) < t.weekly_load_target).length;
  const over = stageTeachers.filter((t) => (loadMap.get(t.id) ?? 0) > t.weekly_load_max && !t.allow_overload).length;

  const qualified = subject ? stageTeachers.filter((t) => t.teacher_subjects.some((s) => s.subject_id === subject.id)).map((t) => ({
    id: t.id, name: t.full_name, target: t.weekly_load_target, max: t.weekly_load_max,
    assigned: loadMap.get(t.id) ?? 0, shared: t.teacher_stage_assignments.length > 1,
  })) : [];
  const editorRows = subject ? stageClasses.map((c) => {
    const r = R.find((x) => x.classroom_id === c.id && x.subject_id === subject.id);
    return { classroom_id: c.id, name: c.name, grade: c.grade, weekly_periods: r?.weekly_periods ?? 0, double_periods: r?.double_periods ?? 0, teacher_id: r?.teacher_id ?? null };
  }) : [];
  const tName = new Map(teachers.map((t) => [t.id, t.short_name || t.full_name]));

  return (
    <>
      <PageHeader title="الأنصبة والإسناد" description="حدد عدد حصص كل مادة في كل فصل ومن يدرّسها، وقارن النصاب المطلوب بالموزّع فعليًا" />
      <StageTabs stages={stages} current={stage.id} base="/loads" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="الحصص المطلوبة أسبوعيًا" value={total} icon={<BookOpen />} />
        <StatCard label="حصص غير مسندة" value={unassigned} icon={<CircleAlert />} tone={unassigned ? "destructive" : "success"} />
        <StatCard label="معلمون بنصاب ناقص" value={under} icon={<Users />} tone={under ? "orange" : "success"} />
        <StatCard label="معلمون بنصاب زائد" value={over} icon={<Scale />} tone={over ? "destructive" : "success"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[14rem_1fr]">
        <Card className="h-fit">
          <CardContent className="space-y-1 p-2">
            {stageSubjects.map((s) => {
              const rs = R.filter((r) => r.subject_id === s.id);
              const un = rs.filter((r) => !r.teacher_id).reduce((a, r) => a + r.weekly_periods, 0);
              return (
                <Link key={s.id} href={`/loads?stage=${stage.id}&subject=${s.id}`}
                  className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-muted", s.id === subject?.id && "bg-primary/10 font-semibold text-primary")}>
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="flex-1 truncate">{s.name}</span>
                  {un ? <Badge variant="destructive">{un}</Badge> : rs.length ? <Badge variant="success">✓</Badge> : null}
                </Link>
              );
            })}
          </CardContent>
        </Card>
        {subject ? (
          <div className="space-y-2">
            <h2 className="flex items-center gap-2 text-lg font-bold"><span className="size-3 rounded-full" style={{ background: subject.color }} />{subject.name}
              <span className="text-sm font-normal text-muted-foreground">· {qualified.length} معلم مؤهل</span></h2>
            <RequirementsEditor key={subject.id} subject={subject} rows={editorRows} teachers={qualified} canEdit={profile.can_write} />
          </div>
        ) : <p className="text-muted-foreground">لا توجد مواد في هذه المرحلة</p>}
      </div>

      <Card>
        <CardHeader><CardTitle>مصفوفة الإسناد — {stage.name}</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full border-collapse text-xs">
            <thead><tr className="bg-muted/60">
              <th className="sticky right-0 bg-muted p-2 text-right">الفصل</th>
              {stageSubjects.map((s) => <th key={s.id} className="p-2 font-medium" style={{ borderTop: `3px solid ${s.color}` }}>{s.name}</th>)}
              <th className="p-2">المجموع</th>
            </tr></thead>
            <tbody>
              {stageClasses.map((c) => {
                const rs = R.filter((r) => r.classroom_id === c.id);
                return (
                  <tr key={c.id} className="border-t">
                    <td className="sticky right-0 bg-card p-2 font-medium">{c.name}</td>
                    {stageSubjects.map((s) => {
                      const r = rs.find((x) => x.subject_id === s.id);
                      return <td key={s.id} className={cn("p-1.5 text-center", r && !r.teacher_id && "bg-destructive/10 text-destructive")}>
                        {r ? <><span className="tabular font-semibold">{r.weekly_periods}</span>
                          <div className="truncate text-[10px] text-muted-foreground">{r.teacher_id ? tName.get(r.teacher_id) : "غير مسند"}</div></> : "—"}
                      </td>;
                    })}
                    <td className="tabular p-2 text-center font-bold">{rs.reduce((a, r) => a + r.weekly_periods, 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>أنصبة معلمي {stage.name}</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>المعلم</TH><TH className="text-center">في هذه المرحلة</TH><TH className="text-center">الإجمالي (كل المراحل)</TH>
              <TH className="text-center">المستهدف</TH><TH className="text-center">المتبقي</TH><TH className="text-center">الزائد</TH></TR></THead>
            <TBody>
              {stageTeachers.map((t) => {
                const a = loadMap.get(t.id) ?? 0;
                const rem = Math.max(0, t.weekly_load_target - a), ex = Math.max(0, a - t.weekly_load_target);
                return (
                  <TR key={t.id}>
                    <TD><Link href={`/teachers/${t.id}`} className="hover:text-primary hover:underline">{t.full_name}</Link>
                      {t.teacher_stage_assignments.length > 1 ? <Badge variant="warning" className="ms-2">مشترك</Badge> : null}</TD>
                    <TD className="tabular text-center">{inStage.get(t.id) ?? 0}</TD>
                    <TD className="tabular text-center font-semibold">{a}</TD>
                    <TD className="tabular text-center">{t.weekly_load_target}</TD>
                    <TD className="tabular text-center">{rem ? <Badge variant="warning">{rem}</Badge> : "—"}</TD>
                    <TD className="tabular text-center">{ex ? <Badge variant={a > t.weekly_load_max && !t.allow_overload ? "destructive" : "navy"}>{ex}</Badge> : "—"}</TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
