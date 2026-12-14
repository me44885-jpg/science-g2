import { NextResponse, type NextRequest } from "next/server";
import { getProfile, getCurrentYear } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildWorkbook } from "@/lib/excel/workbook";

/** تصدير البيانات الحالية إلى Excel (بصيغة قابلة لإعادة الاستيراد)، أو قالب فارغ بـ ?empty=1 */
export async function GET(req: NextRequest) {
  const profile = await getProfile().catch(() => null);
  if (!profile || profile.role_code === "viewer") return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  const empty = req.nextUrl.searchParams.get("empty") === "1";
  let data = {};
  if (!empty) {
    const sb = await createClient();
    const year = await getCurrentYear();
    const { data: stages } = await sb.from("stages").select("id, name").eq("academic_year_id", year?.id ?? "").order("sort_order");
    const st = new Map((stages ?? []).map((s) => [s.id, s.name]));
    const ids = [...st.keys()];
    const [{ data: subjects }, { data: teachers }, { data: classrooms }, { data: reqs }] = await Promise.all([
      sb.from("subjects").select("*").in("stage_id", ids).order("stage_id").order("code"),
      sb.from("teachers").select("*, teacher_stage_assignments(stage_id), teacher_subjects(subjects(code))").order("employee_code"),
      sb.from("classrooms").select("*").in("stage_id", ids).order("stage_id").order("grade").order("sort_order"),
      sb.from("class_subject_requirements").select("weekly_periods, double_periods, classrooms!inner(code, stage_id, grade, sort_order), subjects(code), teachers(employee_code)"),
    ]);
    const tCode = new Map((teachers ?? []).map((t) => [t.id, t.employee_code]));
    const yn = (b: boolean) => (b ? "نعم" : "لا");
    data = {
      subjects: (subjects ?? []).map((s) => ({ ...s, stage: st.get(s.stage_id), allow_last_period: yn(s.allow_last_period) })),
      teachers: (teachers ?? []).map((t) => ({ ...t, can_do_duty: yn(t.can_do_duty),
        stages: t.teacher_stage_assignments.map((a: { stage_id: string }) => st.get(a.stage_id)).filter(Boolean).join("، "),
        subjects: [...new Set(t.teacher_subjects.map((x: { subjects: { code: string } | null }) => x.subjects?.code).filter(Boolean))].join(", ") })),
      classrooms: (classrooms ?? []).map((c) => ({ ...c, stage: st.get(c.stage_id), homeroom_code: c.homeroom_teacher_id ? tCode.get(c.homeroom_teacher_id) : "" })),
      requirements: (reqs ?? []).filter((r) => st.has(r.classrooms.stage_id))
        .sort((a, b) => a.classrooms.stage_id.localeCompare(b.classrooms.stage_id) || a.classrooms.grade - b.classrooms.grade || a.classrooms.sort_order - b.classrooms.sort_order)
        .map((r) => ({ stage: st.get(r.classrooms.stage_id), classroom_code: r.classrooms.code, subject_code: r.subjects?.code,
          weekly_periods: r.weekly_periods, double_periods: r.double_periods, teacher_code: r.teachers?.employee_code ?? "" })),
    };
  }
  const buf = await buildWorkbook(data, profile.school_name);
  const name = empty ? "قالب-استيراد-أجيال-المواهب.xlsx" : `بيانات-أجيال-المواهب-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new NextResponse(new Uint8Array(buf), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
  } });
}
