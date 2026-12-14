"use server";
import { z } from "zod";
import { mutate, must, type ActionResult } from "@/lib/actions";
import { zId, zIds, zInt, zOptId, zOptText, zText, zTime } from "@/lib/zod-helpers";

const R = ["/duties", "/"];
const del = (table: "duty_periods" | "duty_locations" | "duty_requirements", msg: string) => async (id: string) =>
  mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => { must(await sb.from(table).delete().eq("id", id)); }, { revalidate: R, success: msg });

const periodSchema = z.object({
  id: z.string().optional(), stage_id: zId,
  kind: z.enum(["start_of_day", "break", "end_of_day", "other"]),
  name: zText("اسم الفترة مطلوب"), start_time: zTime, end_time: zTime,
  report_minutes_before: zInt(0, 60, "دقائق الحضور المبكر"), sort_order: zInt(0, 100, "الترتيب"),
}).refine((d) => d.end_time > d.start_time, { message: "وقت النهاية قبل البداية" });
export async function saveDutyPeriod(_: ActionResult, fd: FormData) {
  return mutate(fd, periodSchema, async ({ id, ...row }, sb) => {
    if (id) must(await sb.from("duty_periods").update(row).eq("id", id));
    else must(await sb.from("duty_periods").insert(row));
  }, { revalidate: R, success: "تم حفظ فترة المناوبة" });
}
export const deleteDutyPeriod = async (id: string) => del("duty_periods", "حُذفت الفترة")(id);

const locSchema = z.object({
  id: z.string().optional(), stage_id: zId,
  group_name: zText("المجموعة مطلوبة"), name: zText("اسم الموقع مطلوب"), sort_order: zInt(0, 200, "الترتيب"),
});
export async function saveDutyLocation(_: ActionResult, fd: FormData) {
  return mutate(fd, locSchema, async ({ id, ...row }, sb) => {
    if (id) must(await sb.from("duty_locations").update(row).eq("id", id));
    else must(await sb.from("duty_locations").insert(row));
  }, { revalidate: R, success: "تم حفظ الموقع" });
}
export const deleteDutyLocation = async (id: string) => del("duty_locations", "حُذف الموقع")(id);

const optNum = z.union([z.literal(""), z.coerce.number().int().min(1).max(12)]).optional()
  .transform((v) => (v === "" || v === undefined ? null : v));
const reqSchema = z.object({
  id: z.string().optional(),
  duty_location_id: zId, duty_period_id: zId,
  weekdays: z.array(z.string()).min(1, "اختر يومًا واحدًا على الأقل").transform((a) => a.map(Number)),
  frequency: z.enum(["daily", "weekly"]),
  teachers_needed: zInt(1, 10, "عدد المعلمين"),
  require_free_period_before: optNum, require_free_period_after: optNum,
  eligible_teacher_ids: zIds, excluded_teacher_ids: zIds,
});
export async function saveDutyRequirement(_: ActionResult, fd: FormData) {
  return mutate(fd, reqSchema, async ({ id, ...row }, sb) => {
    if (id) must(await sb.from("duty_requirements").update(row).eq("id", id));
    else must(await sb.from("duty_requirements").insert(row));
  }, { arrays: ["weekdays", "eligible_teacher_ids", "excluded_teacher_ids"], revalidate: R, success: "تم حفظ احتياج المناوبة" });
}
export const deleteDutyRequirement = async (id: string) => del("duty_requirements", "حُذف الاحتياج")(id);

const sheetSchema = z.object({
  id: z.string().optional(), stage_id: zId, academic_term_id: zOptId,
  title: zText("العنوان مطلوب"), supervisors: zOptText,
  instructions: z.string().optional().transform((s) => (s ?? "").split("\n").map((l) => l.trim()).filter(Boolean)),
});
export async function saveDutySheet(_: ActionResult, fd: FormData) {
  return mutate(fd, sheetSchema, async ({ id, ...row }, sb) => {
    if (id) must(await sb.from("duty_sheets").update(row).eq("id", id));
    else must(await sb.from("duty_sheets").insert(row));
  }, { revalidate: R, success: "تم حفظ ورقة المناوبات" });
}
