"use server";
import { z } from "zod";
import { getCurrentYear } from "@/lib/auth";
import { mutate, must, type ActionResult } from "@/lib/actions";
import { zBool, zColor, zId, zInt, zText, zTime } from "@/lib/zod-helpers";

const R = ["/stages", "/"];

const stageSchema = z.object({
  id: z.string().optional(),
  code: z.enum(["primary_lower", "primary_upper", "middle", "secondary"], { message: "اختر نوع المرحلة" }),
  name: zText("اسم المرحلة مطلوب"),
  color: zColor,
  sort_order: zInt(1, 20, "الترتيب"),
  transition_minutes: zInt(0, 60, "دقائق الانتقال"),
  weekdays: z.array(z.coerce.number().int().min(0).max(6)).min(1, "اختر يومًا دراسيًا واحدًا على الأقل"),
});

export async function saveStage(_: ActionResult, fd: FormData) {
  return mutate(fd, stageSchema, async (d, sb) => {
    const year = await getCurrentYear();
    if (!year) return { error: "لا يوجد عام دراسي حالي" };
    const { weekdays, id, ...row } = d;
    let stageId = id;
    if (id) must(await sb.from("stages").update(row).eq("id", id));
    else stageId = must(await sb.from("stages").insert({ ...row, academic_year_id: year.id }).select("id").single()).id;
    // أيام الدراسة: تفعيل المختار وتعطيل غيره (دون حذف حتى لا يضيع السجل)
    const rows = [0, 1, 2, 3, 4, 5, 6].map((w) => ({ stage_id: stageId!, weekday: w, is_active: weekdays.includes(w) }));
    must(await sb.from("stage_days").upsert(rows, { onConflict: "stage_id,weekday" }));
    if (!id) {
      // ملف توقيت افتراضي فارغ للمرحلة الجديدة
      must(await sb.from("timing_profiles").insert({ stage_id: stageId!, name: "التوقيت الشتوي", is_default: true, is_active: true }));
    }
    return { id: stageId };
  }, { arrays: ["weekdays"], revalidate: R, success: "تم حفظ المرحلة" });
}

export async function deleteStage(id: string) {
  return mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => {
    must(await sb.from("stages").delete().eq("id", id));
  }, { revalidate: R, success: "تم حذف المرحلة" });
}

const profileSchema = z.object({
  id: z.string().optional(),
  stage_id: zId,
  name: zText("اسم ملف التوقيت مطلوب"),
  is_active: zBool,
  copy_from: z.string().optional(),
  valid_from: z.string().optional().transform((v) => v || null),
  valid_to: z.string().optional().transform((v) => v || null),
});

export async function saveProfile(_: ActionResult, fd: FormData) {
  return mutate(fd, profileSchema, async (d, sb) => {
    const { id, copy_from, ...row } = d;
    if (id) {
      must(await sb.from("timing_profiles").update(row).eq("id", id));
      return;
    }
    const created = must(await sb.from("timing_profiles").insert(row).select("id").single());
    if (copy_from) {
      const src = must(await sb.from("periods").select("weekday, seq, kind, period_no, label, start_time, end_time").eq("timing_profile_id", copy_from));
      if (src.length) must(await sb.from("periods").insert(src.map((p) => ({ ...p, timing_profile_id: created.id }))));
    }
  }, { revalidate: R, success: "تم حفظ ملف التوقيت" });
}

export async function setDefaultProfile(stageId: string, profileId: string) {
  return mutate({ stageId, profileId }, z.object({ stageId: zId, profileId: zId }), async (d, sb) => {
    must(await sb.from("timing_profiles").update({ is_default: false }).eq("stage_id", d.stageId));
    must(await sb.from("timing_profiles").update({ is_default: true, is_active: true }).eq("id", d.profileId));
  }, { revalidate: R, success: "أصبح هذا التوقيت هو الافتراضي" });
}

export async function deleteProfile(id: string) {
  return mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => {
    const p = must(await sb.from("timing_profiles").select("is_default").eq("id", id).single());
    if (p.is_default) return { error: "لا يمكن حذف التوقيت الافتراضي؛ اجعل توقيتًا آخر افتراضيًا أولًا" };
    must(await sb.from("timing_profiles").delete().eq("id", id));
  }, { revalidate: R, success: "تم حذف ملف التوقيت" });
}

const periodRow = z.object({
  kind: z.enum(["lesson", "break", "prayer", "assembly", "activity", "blocked"]),
  label: zText("اسم الفترة مطلوب"),
  start_time: zTime,
  end_time: zTime,
}).refine((r) => r.end_time > r.start_time, { message: "وقت النهاية يجب أن يكون بعد البداية" });

const periodsSchema = z.object({ profile_id: zId, rows: z.array(periodRow).max(20) })
  .refine((d) => {
    const s = [...d.rows].sort((a, b) => a.start_time.localeCompare(b.start_time));
    return s.every((r, i) => i === 0 || r.start_time >= s[i - 1].end_time);
  }, { message: "توجد فترتان متداخلتان في الأوقات" });

/** حفظ جميع فترات اليوم لملف توقيت (استبدال كامل، مع ترقيم الحصص تلقائيًا حسب الترتيب الزمني) */
export async function savePeriods(profile_id: string, rows: { kind: string; label: string; start_time: string; end_time: string }[]) {
  return mutate({ profile_id, rows }, periodsSchema, async (d, sb) => {
    const sorted = [...d.rows].sort((a, b) => a.start_time.localeCompare(b.start_time));
    let n = 0;
    const out = sorted.map((r, i) => ({
      timing_profile_id: d.profile_id, weekday: null, seq: i + 1, kind: r.kind, label: r.label,
      start_time: r.start_time, end_time: r.end_time, period_no: r.kind === "lesson" ? ++n : null,
    }));
    must(await sb.rpc("replace_periods", { p_profile: d.profile_id, p_rows: out }));
  }, { revalidate: R, success: "تم حفظ أوقات الحصص" });
}
