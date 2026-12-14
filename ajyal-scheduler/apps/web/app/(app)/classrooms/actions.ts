"use server";
import { z } from "zod";
import { mutate, must, type ActionResult } from "@/lib/actions";
import { zId, zInt, zOptId, zOptText, zText } from "@/lib/zod-helpers";

const R = ["/classrooms", "/loads", "/"];
const schema = z.object({
  id: z.string().optional(),
  stage_id: zId,
  grade: zInt(1, 12, "الصف"),
  section: zText("الشعبة مطلوبة"),
  code: zText("رمز الفصل مطلوب"),
  name: zText("اسم الفصل مطلوب"),
  student_count: z.union([z.coerce.number().int().min(0).max(80), z.literal("")]).optional().transform((v) => (v === "" || v === undefined ? null : v)),
  homeroom_teacher_id: zOptId,
  sort_order: zInt(0, 500, "الترتيب"),
  print_notes: zOptText,
});

export async function saveClassroom(_: ActionResult, fd: FormData) {
  return mutate(fd, schema, async ({ id, ...row }, sb) => {
    if (id) must(await sb.from("classrooms").update(row).eq("id", id));
    else {
      const c = must(await sb.from("classrooms").insert(row).select("id").single());
      // خطة الفصل الافتراضية من مواد المرحلة
      must(await sb.rpc("apply_default_requirements", { p_stage: row.stage_id, p_classroom: c.id }));
    }
  }, { revalidate: R, success: "تم حفظ الفصل" });
}

export async function deleteClassroom(id: string) {
  return mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => {
    must(await sb.from("classrooms").delete().eq("id", id));
  }, { revalidate: R, success: "تم حذف الفصل" });
}

const bulkSchema = z.object({
  stage_id: zId,
  grade: zInt(1, 12, "الصف"),
  grade_name: zText("اسم الصف مطلوب"),
  sections: zText("أدخل الشعب").transform((s) => s.split(/[\s,،]+/).filter(Boolean)),
});

/** إنشاء عدة شعب لصف واحد دفعة واحدة: رابع/أ، رابع/ب ... */
export async function bulkCreateClassrooms(_: ActionResult, fd: FormData) {
  return mutate(fd, bulkSchema, async (d, sb) => {
    const latin = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    const rows = d.sections.map((s, i) => ({
      stage_id: d.stage_id, grade: d.grade, section: s, code: `${d.grade}${latin[i] ?? i + 1}`,
      name: `${d.grade_name}/${s}`, sort_order: d.grade * 20 + i,
    }));
    const created = must(await sb.from("classrooms").insert(rows).select("id"));
    // الخطة الافتراضية للفصول الجديدة فقط — لا تُمس خطط الفصول الموجودة
    for (const c of created) must(await sb.rpc("apply_default_requirements", { p_stage: d.stage_id, p_classroom: c.id }));
    return { message: `أُنشئت ${rows.length} فصول` };
  }, { revalidate: R });
}
