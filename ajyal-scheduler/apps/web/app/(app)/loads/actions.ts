"use server";
import { z } from "zod";
import { mutate, must } from "@/lib/actions";
import { zId } from "@/lib/zod-helpers";

const R = ["/loads", "/classrooms", "/teachers", "/"];
const row = z.object({
  classroom_id: zId, subject_id: zId,
  weekly_periods: z.number().int().min(0).max(20),
  double_periods: z.number().int().min(0).max(10),
  teacher_id: z.uuid().nullable(),
}).refine((r) => r.double_periods * 2 <= r.weekly_periods, { message: "عدد الحصص المتصلة × 2 يتجاوز عدد الحصص الأسبوعية" });

/** حفظ خطة مادة (أو أكثر) لعدة فصول دفعة واحدة */
export async function saveRequirements(rows: z.input<typeof row>[]) {
  return mutate({ rows }, z.object({ rows: z.array(row).min(1) }), async ({ rows }, sb) => {
    const keep = rows.filter((r) => r.weekly_periods > 0);
    const drop = rows.filter((r) => r.weekly_periods === 0);
    if (keep.length) must(await sb.from("class_subject_requirements").upsert(keep, { onConflict: "classroom_id,subject_id" }));
    for (const r of drop) must(await sb.from("class_subject_requirements").delete().eq("classroom_id", r.classroom_id).eq("subject_id", r.subject_id));
    return { message: `حُفظت خطة ${rows.length} فصل` };
  }, { revalidate: R });
}
