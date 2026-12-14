"use server";
import { z } from "zod";
import { mutate, must, type ActionResult } from "@/lib/actions";
import { getCurrentYear, getProfile } from "@/lib/auth";
import { EngineError, engineFetch, loadEngineTables, type EngineIssue } from "@/lib/engine";
import { createClient } from "@/lib/supabase/server";
import { zBool, zId, zOptText } from "@/lib/zod-helpers";

const isStaff = (p: { role_code: string }) => p.role_code === "admin" || p.role_code === "scheduler";

const runSchema = z.object({
  stage_ids: z.array(z.uuid()).min(1, "اختر مرحلة واحدة على الأقل"),
  time_limit: z.coerce.number().int().min(10, "المهلة 10 ثوانٍ على الأقل").max(900, "المهلة 15 دقيقة على الأكثر"),
  version_name: zOptText,
  kind: z.enum(["regular", "revised", "exams", "temporary"]),
  notes: zOptText,
});

export type PreflightResult = {
  ok?: boolean;
  error?: string;
  issues?: EngineIssue[];
  summary?: Record<string, number>;
};

export async function runPreflight(stageIds: string[]): Promise<PreflightResult> {
  const profile = await getProfile();
  if (!isStaff(profile)) return { error: "لا تملك صلاحية إنشاء الجداول" };
  const year = await getCurrentYear();
  if (!year) return { error: "لا توجد سنة دراسية حالية" };
  if (!stageIds.length) return { error: "اختر مرحلة واحدة على الأقل" };
  try {
    const tables = await loadEngineTables(year.id);
    return await engineFetch<PreflightResult>("/preflight", { method: "POST", json: { tables, stage_ids: stageIds } });
  } catch (e) {
    return { error: e instanceof EngineError ? e.message : "تعذّر تنفيذ الفحص المسبق" };
  }
}

export async function startRun(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return mutate(fd, runSchema, async (d, sb) => {
    const year = await getCurrentYear();
    if (!year) return { error: "لا توجد سنة دراسية حالية" };
    const tables = await loadEngineTables(year.id);
    const run = must(await sb.from("schedule_runs").insert({
      academic_year_id: year.id, status: "running", stage_ids: d.stage_ids, started_at: new Date().toISOString(),
      params: { time_limit: d.time_limit, version_name: d.version_name ?? "", kind: d.kind, notes: d.notes ?? "" },
      input_snapshot: JSON.parse(JSON.stringify(tables)), progress: 1, progress_message: "إرسال البيانات إلى المحرك…",
    }).select("id").single());
    try {
      const job = await engineFetch<{ job_id: string }>("/jobs", {
        method: "POST", json: { tables, stage_ids: d.stage_ids, options: { time_limit: d.time_limit } },
      });
      must(await sb.from("schedule_runs").update({ engine_job_id: job.job_id }).eq("id", run.id));
    } catch (e) {
      const msg = e instanceof EngineError ? e.message : "تعذّر تشغيل المحرك";
      await sb.from("schedule_runs").update({ status: "failed", error: msg, finished_at: new Date().toISOString(), progress: 100 }).eq("id", run.id);
      return { error: msg };
    }
    return { id: run.id, message: "بدأ إنشاء الجدول" };
  }, { arrays: ["stage_ids"], permission: isStaff, revalidate: ["/generate", "/"], success: "بدأ إنشاء الجدول" });
}

const ruleSchema = z.object({
  id: zId,
  is_enabled: zBool,
  weight: z.coerce.number().int().min(0, "الوزن بين 0 و1000").max(1000, "الوزن بين 0 و1000"),
});

/** القيود الإلزامية التي يجوز تعطيلها (البقية لا تُعطّل أبدًا) */
const TOGGLEABLE_HARD = ["duty_requires_free_adjacent", "subject_max_per_day", "double_periods", "teacher_daily_max"];

export async function saveRule(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return mutate(fd, ruleSchema, async (d, sb) => {
    const rule = must(await sb.from("scheduling_rules").select("code, is_hard").eq("id", d.id).single());
    if (rule.is_hard && !d.is_enabled && !TOGGLEABLE_HARD.includes(rule.code)) {
      return { error: "هذا قيد إلزامي أساسي ولا يمكن تعطيله" };
    }
    must(await sb.from("scheduling_rules").update(rule.is_hard ? { is_enabled: d.is_enabled } : { is_enabled: d.is_enabled, weight: d.weight }).eq("id", d.id));
  }, { permission: isStaff, revalidate: ["/generate"], success: "تم حفظ القاعدة" });
}

export async function deleteRun(id: string): Promise<ActionResult> {
  return mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => {
    const r = must(await sb.from("schedule_runs").select("status").eq("id", id).single());
    if (r.status === "running" || r.status === "queued") return { error: "لا يمكن حذف تشغيل قيد التنفيذ" };
    must(await sb.from("schedule_runs").delete().eq("id", id));
  }, { permission: isStaff, revalidate: ["/generate"], success: "تم حذف السجل" });
}

export async function getRunStatus(id: string) {
  const sb = await createClient();
  return (await sb.from("schedule_runs").select("id, status, progress, progress_message, version_id, error").eq("id", id).maybeSingle()).data;
}
