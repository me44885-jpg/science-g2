"use server";
import { z } from "zod";
import { mutate, must, type ActionResult } from "@/lib/actions";
import { zBool, zColor, zId, zInt, zOptText, zText } from "@/lib/zod-helpers";

const R = ["/subjects", "/loads", "/"];

const schema = z.object({
  id: z.string().optional(),
  stage_id: zId,
  code: zText("رمز المادة مطلوب").max(12, "الرمز 12 حرفًا كحد أقصى"),
  name: zText("اسم المادة مطلوب"),
  specialization: zOptText,
  color: zColor,
  display_tag: zOptText,
  default_weekly_periods: zInt(0, 20, "الحصص الأسبوعية"),
  double_periods_per_week: zInt(0, 10, "الحصص المتصلة"),
  max_per_day: zInt(1, 7, "الحد اليومي"),
  allow_last_period: zBool,
  required_room_type: zOptText,
  notes: zOptText,
}).refine((d) => d.double_periods_per_week * 2 <= d.default_weekly_periods, {
  message: "كل حصة متصلة تعادل حصتين: لا يمكن أن تتجاوز المتصلة نصف الحصص الأسبوعية",
});

export async function saveSubject(_: ActionResult, fd: FormData) {
  return mutate(fd, schema, async ({ id, ...row }, sb) => {
    if (id) must(await sb.from("subjects").update(row).eq("id", id));
    else must(await sb.from("subjects").insert(row));
  }, { revalidate: R, success: "تم حفظ المادة" });
}

export async function deleteSubject(id: string) {
  return mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => {
    must(await sb.from("subjects").delete().eq("id", id));
  }, { revalidate: R, success: "تم حذف المادة" });
}

/** نسخ مادة إلى جميع فصول المرحلة بعدد حصصها الافتراضي */
export async function applySubjectToClasses(stageId: string) {
  return mutate({ stageId }, z.object({ stageId: zId }), async ({ stageId }, sb) => {
    const n = must(await sb.rpc("apply_default_requirements", { p_stage: stageId }));
    return { message: n ? `أُضيفت ${n} مادة إلى خطط الفصول` : "خطط الفصول مكتملة بالفعل" };
  }, { revalidate: R });
}
