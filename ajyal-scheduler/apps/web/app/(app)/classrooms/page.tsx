import { PageHeader } from "@/components/layout/page-header";
import { StageTabs } from "@/components/layout/stage-tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getProfile } from "@/lib/auth";
import { getClassrooms, getStages, getTeachers } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { ClassroomActions, ClassroomToolbar } from "./classrooms-client";

export default async function ClassroomsPage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const [profile, stages, classrooms, teachers, sp] = await Promise.all([getProfile(), getStages(), getClassrooms(), getTeachers(), searchParams]);
  const stage = stages.find((s) => s.id === sp.stage) ?? stages[0];
  const supabase = await createClient();
  const { data: loads } = await supabase.from("v_classroom_load").select("*").eq("stage_id", stage?.id ?? "");
  const loadMap = new Map((loads ?? []).map((l) => [l.classroom_id, l]));
  const rows = classrooms.filter((c) => c.stage_id === stage?.id);
  const tOpts = teachers.filter((t) => t.teacher_stage_assignments.some((a) => a.stage_id === stage?.id))
    .map((t) => ({ value: t.id, label: t.full_name }));
  const tName = new Map(teachers.map((t) => [t.id, t.full_name]));

  return (
    <>
      <PageHeader title="الفصول الدراسية" description="لكل فصل جدول مستقل وخطة مواد؛ عدد الحصص المطلوبة يجب ألا يتجاوز الخانات المتاحة"
        actions={profile.can_write && stage ? <ClassroomToolbar stageId={stage.id} teachers={tOpts} nextOrder={rows.length + 1} /> : null} />
      <StageTabs stages={stages} current={stage?.id} base="/classrooms" />
      <Card>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>الفصل</TH><TH>الرمز</TH><TH>معلم الفصل</TH><TH className="text-center">الطلاب</TH>
              <TH className="text-center">الحصص المطلوبة / المتاحة</TH><TH className="text-center">غير مسندة</TH><TH /></TR></THead>
            <TBody>
              {rows.map((c) => {
                const l = loadMap.get(c.id);
                const over = l && l.required_periods! > l.available_slots!;
                return (
                  <TR key={c.id}>
                    <TD className="font-medium">{c.name}</TD>
                    <TD className="tabular text-muted-foreground" dir="ltr">{c.code}</TD>
                    <TD>{c.homeroom_teacher_id ? tName.get(c.homeroom_teacher_id) : <span className="text-muted-foreground">—</span>}</TD>
                    <TD className="tabular text-center">{c.student_count ?? "—"}</TD>
                    <TD className="tabular text-center">
                      <Badge variant={over ? "destructive" : l?.required_periods === l?.available_slots ? "success" : "warning"}>
                        {l?.required_periods ?? 0} / {l?.available_slots ?? 0}
                      </Badge>
                    </TD>
                    <TD className="tabular text-center">{l?.unassigned_periods ? <Badge variant="destructive">{l.unassigned_periods}</Badge> : "—"}</TD>
                    <TD><ClassroomActions c={c} teachers={tOpts} canEdit={profile.can_write} /></TD>
                  </TR>
                );
              })}
              {!rows.length ? <TR><TD colSpan={7} className="p-8 text-center text-muted-foreground">لا توجد فصول</TD></TR> : null}
            </TBody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        <Badge variant="success">أخضر</Badge> الخطة تملأ جميع الخانات · <Badge variant="warning">أصفر</Badge> توجد خانات فارغة · <Badge variant="destructive">أحمر</Badge> الحصص المطلوبة أكثر من المتاح (يستحيل إنشاء الجدول)
      </p>
    </>
  );
}
