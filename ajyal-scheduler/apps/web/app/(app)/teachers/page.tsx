import { PageHeader } from "@/components/layout/page-header";
import { getProfile } from "@/lib/auth";
import { getStages, getSubjects, getTeachers } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { TeachersTable, type TeacherRow } from "./teachers-client";

export default async function TeachersPage() {
  const [profile, stages, subjects, teachers] = await Promise.all([getProfile(), getStages(), getSubjects(), getTeachers()]);
  const supabase = await createClient();
  const { data: loads } = await supabase.from("v_teacher_loads").select("teacher_id, assigned_periods");
  const load = new Map((loads ?? []).map((l) => [l.teacher_id, l.assigned_periods ?? 0]));
  const stageName = new Map(stages.map((s) => [s.id, s.name]));
  const rows: TeacherRow[] = teachers.map((t) => ({
    ...t,
    workdays: t.workdays.map(String),
    stage_ids: t.teacher_stage_assignments.map((a) => a.stage_id),
    subject_ids: t.teacher_subjects.map((s) => s.subject_id),
    assigned: load.get(t.id) ?? 0,
  }));
  const subjOpts = subjects.map((s) => ({ value: s.id, label: s.name, group: stageName.get(s.stage_id) }));
  return (
    <>
      <PageHeader title="المعلمون" description="كل معلم يُسجَّل مرة واحدة على مستوى المدرسة، ويُربط بالمراحل والمواد التي يدرّسها" />
      <TeachersTable rows={rows} canEdit={profile.can_write} subjects={subjOpts}
        stages={stages.map((s) => ({ value: s.id, label: s.name, color: s.color }))} />
    </>
  );
}
