import { PageHeader } from "@/components/layout/page-header";
import { StageTabs } from "@/components/layout/stage-tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getProfile } from "@/lib/auth";
import { ROOM_TYPES, getStages, getSubjects, roomTypeLabel } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { SubjectRowActions, SubjectToolbar } from "./subjects-client";

export default async function SubjectsPage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const [profile, stages, subjects, sp] = await Promise.all([getProfile(), getStages(), getSubjects(), searchParams]);
  const stage = stages.find((s) => s.id === sp.stage) ?? stages[0];
  const supabase = await createClient();
  const [{ data: quals }, { data: reqs }] = await Promise.all([
    supabase.from("teacher_subjects").select("subject_id"),
    supabase.from("class_subject_requirements").select("subject_id, weekly_periods, teacher_id"),
  ]);
  const qualCount = new Map<string, number>(); for (const q of quals ?? []) qualCount.set(q.subject_id, (qualCount.get(q.subject_id) ?? 0) + 1);
  const need = new Map<string, { total: number; classes: number }>();
  for (const r of reqs ?? []) { const x = need.get(r.subject_id) ?? { total: 0, classes: 0 }; x.total += r.weekly_periods; x.classes++; need.set(r.subject_id, x); }
  const rows = subjects.filter((s) => s.stage_id === stage?.id);
  const totalDefault = rows.reduce((a, s) => a + s.default_weekly_periods, 0);

  return (
    <>
      <PageHeader title="المواد الدراسية" description="لكل مرحلة موادها وعدد حصصها والحصص المتصلة ولونها في الجداول"
        actions={profile.can_write && stage ? <SubjectToolbar stageId={stage.id} roomTypes={ROOM_TYPES} /> : null} />
      <StageTabs stages={stages} current={stage?.id} base="/subjects" />
      <Card>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>المادة</TH><TH>الرمز</TH><TH className="text-center">حصص/أسبوع</TH><TH className="text-center">متصلة</TH>
              <TH>الغرفة</TH><TH className="text-center">المعلمون المؤهلون</TH><TH className="text-center">الاحتياج الفعلي</TH><TH /></TR></THead>
            <TBody>
              {rows.map((s) => {
                const n = need.get(s.id);
                return (
                  <TR key={s.id}>
                    <TD>
                      <div className="flex items-center gap-2">
                        <span className="size-3 shrink-0 rotate-45 rounded-sm" style={{ background: s.color }} />
                        <span className="font-medium">{s.name}</span>
                        {s.display_tag ? <Badge variant="muted">{s.display_tag}</Badge> : null}
                        {!s.allow_last_period ? <Badge variant="warning">ليست في الأخيرة</Badge> : null}
                      </div>
                    </TD>
                    <TD className="tabular text-muted-foreground" dir="ltr">{s.code}</TD>
                    <TD className="tabular text-center">{s.default_weekly_periods}</TD>
                    <TD className="tabular text-center">{s.double_periods_per_week || "—"}</TD>
                    <TD>{s.required_room_type ? <Badge variant="navy">{roomTypeLabel(s.required_room_type)}</Badge> : <span className="text-muted-foreground">فصل الطلاب</span>}</TD>
                    <TD className="tabular text-center">{qualCount.get(s.id) ? qualCount.get(s.id) : <Badge variant="destructive">لا يوجد</Badge>}</TD>
                    <TD className="tabular text-center text-muted-foreground">{n ? `${n.total} حصة / ${n.classes} فصل` : "—"}</TD>
                    <TD><SubjectRowActions subject={s} roomTypes={ROOM_TYPES} canEdit={profile.can_write} /></TD>
                  </TR>
                );
              })}
              {!rows.length ? <TR><TD colSpan={8} className="p-8 text-center text-muted-foreground">لا توجد مواد لهذه المرحلة</TD></TR> : null}
            </TBody>
          </Table>
        </CardContent>
      </Card>
      {rows.length ? <p className="text-sm text-muted-foreground">مجموع الحصص الافتراضية للمواد: <b className="tabular">{totalDefault}</b> حصة أسبوعيًا (قد يختلف حسب الصف؛ يُعدّل لكل فصل من «الأنصبة والإسناد»).</p> : null}
    </>
  );
}
