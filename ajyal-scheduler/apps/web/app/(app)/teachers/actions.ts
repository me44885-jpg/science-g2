"use server";
import { z } from "zod";
import { mutate, must, type ActionResult } from "@/lib/actions";
import { zBool, zId, zIds, zInt, zOptId, zOptText, zText, zTime } from "@/lib/zod-helpers";

const R = ["/teachers", "/loads", "/"];

const teacherSchema = z.object({
  id: z.string().optional(),
  employee_code: zText("الرقم التعريفي مطلوب"),
  full_name: zText("الاسم الكامل مطلوب"),
  short_name: zOptText,
  specialization: zOptText,
  weekly_load_target: zInt(0, 60, "النصاب المستهدف"),
  weekly_load_max: zInt(0, 60, "الحد الأعلى للنصاب"),
  daily_max: zInt(0, 12, "الحد الأعلى اليومي"),
  daily_min: zInt(0, 12, "الحد الأدنى اليومي"),
  workdays: z.array(z.string()).default([]).transform((a) => a.map(Number)),
  can_do_duty: zBool,
  max_duties_per_week: zInt(0, 20, "الحد الأعلى للمناوبات"),
  duty_stage_override_id: zOptId,
  allow_overload: zBool,
  notes: zOptText,
  is_active: zBool,
  stage_ids: zIds,
  subject_ids: zIds,
}).refine((d) => d.daily_min <= d.daily_max, { message: "الحد الأدنى اليومي أكبر من الحد الأعلى" })
  .refine((d) => d.weekly_load_target <= d.weekly_load_max || d.allow_overload, { message: "النصاب المستهدف أكبر من الحد الأعلى (فعّل «موافقة إدارية بتجاوز النصاب»)" })
  .refine((d) => d.stage_ids.length > 0, { message: "اختر مرحلة واحدة على الأقل" })
  .refine((d) => d.workdays.length > 0, { message: "اختر يوم عمل واحدًا على الأقل" });

export async function saveTeacher(_: ActionResult, fd: FormData) {
  return mutate(fd, teacherSchema, async (d, sb) => {
    const id = must(await sb.rpc("save_teacher", { p: { ...d, id: d.id ?? "" } }));
    return { id: id as string };
  }, { arrays: ["workdays", "stage_ids", "subject_ids"], revalidate: R, success: "تم حفظ بيانات المعلم" });
}

export async function deleteTeacher(id: string) {
  return mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => {
    must(await sb.from("teachers").delete().eq("id", id));
  }, { revalidate: R, success: "تم حذف المعلم" });
}

/* ------------------------- التوافر ------------------------- */
const availSchema = z.object({
  teacher_id: zId,
  weekday: zInt(0, 6, "اليوم"),
  start_time: zTime, end_time: zTime,
  is_hard: zBool,
  reason: zOptText,
}).refine((d) => d.end_time > d.start_time, { message: "وقت النهاية قبل وقت البداية" });

export async function addAvailability(_: ActionResult, fd: FormData) {
  return mutate(fd, availSchema, async (d, sb) => {
    must(await sb.from("teacher_availability").insert(d));
  }, { revalidate: ["/teachers"], success: "أُضيفت فترة عدم التوفر" });
}
export async function deleteAvailability(id: string) {
  return mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => {
    must(await sb.from("teacher_availability").delete().eq("id", id));
  }, { revalidate: ["/teachers"], success: "حُذفت الفترة" });
}

/* ------------------------- التفضيلات ------------------------- */
const prefSchema = z.object({
  teacher_id: zId,
  kind: z.enum(["avoid_day", "avoid_first_period", "avoid_last_period", "prefer_compact", "prefer_day_off", "avoid_period"]),
  weekday: z.string().optional(),
  period_no: z.string().optional(),
  weight: zInt(0, 100, "الوزن"),
}).refine((d) => d.kind !== "avoid_day" || d.weekday, { message: "اختر اليوم" })
  .refine((d) => d.kind !== "avoid_period" || d.period_no, { message: "اختر رقم الحصة" });

export async function addPreference(_: ActionResult, fd: FormData) {
  return mutate(fd, prefSchema, async ({ weekday, period_no, ...d }, sb) => {
    const value: Record<string, number> = {};
    if (d.kind === "avoid_day" && weekday) value.weekday = Number(weekday);
    if (d.kind === "avoid_period" && period_no) value.period_no = Number(period_no);
    must(await sb.from("teacher_preferences").insert({ ...d, value }));
  }, { revalidate: ["/teachers"], success: "أُضيف التفضيل" });
}
export async function deletePreference(id: string) {
  return mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => {
    must(await sb.from("teacher_preferences").delete().eq("id", id));
  }, { revalidate: ["/teachers"], success: "حُذف التفضيل" });
}
