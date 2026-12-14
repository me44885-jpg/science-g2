"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mutate, must, pgError, type ActionResult } from "@/lib/actions";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { zId, zOptText } from "@/lib/zod-helpers";

const R = ["/versions", "/timetables", "/"];
const KINDS = z.enum(["regular", "revised", "exams", "temporary"]);

export async function renameVersion(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return mutate(fd, z.object({ id: zId, name: z.string().trim().min(2, "اكتب اسمًا للإصدار").max(120), kind: KINDS, notes: zOptText }),
    async (d, sb) => { must(await sb.from("schedule_versions").update({ name: d.name, kind: d.kind, notes: d.notes ?? null }).eq("id", d.id)); },
    { revalidate: R, success: "تم حفظ بيانات الإصدار" });
}

/** نسخة مسودة: للتعديل على جدول معتمد، أو لاستعادة إصدار سابق */
export async function copyVersion(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return mutate(fd, z.object({ id: zId, name: zOptText, kind: KINDS.optional() }), async (d, sb) => {
    const { data, error } = await sb.rpc("copy_version", { p_version: d.id, p_name: d.name ?? "", p_kind: d.kind ?? "" });
    if (error) return { error };
    return { id: data as string };
  }, { revalidate: R, success: "أُنشئت نسخة مسودة قابلة للتعديل" });
}

export async function approveVersion(id: string): Promise<ActionResult> {
  return mutate({ id }, z.object({ id: zId }), async (d, sb) => {
    const { data, error } = await sb.rpc("approve_version", { p_version: d.id });
    if (error) return { error };
    const n = (data as { archived?: number })?.archived ?? 0;
    return { message: n ? `اعتُمد الجدول، وأُرشف الجدول المعتمد السابق من النوع نفسه` : "اعتُمد الجدول وأصبح ظاهرًا للمشاهدين" };
  }, { revalidate: R, permission: (p) => p.can_approve });
}

export async function archiveVersion(id: string): Promise<ActionResult> {
  return mutate({ id }, z.object({ id: zId }), async (d, sb) => {
    must(await sb.from("schedule_versions").update({ status: "archived" }).eq("id", d.id));
  }, { revalidate: R, success: "أُرشف الإصدار" });
}

export async function deleteVersion(id: string): Promise<ActionResult> {
  return mutate({ id }, z.object({ id: zId }), async (d, sb) => {
    const { error, count } = await sb.from("schedule_versions").delete({ count: "exact" }).eq("id", d.id);
    if (error) return { error };
    if (!count) return { error: "تعذّر حذف الإصدار" };
  }, { revalidate: R, success: "حُذفت المسودة" });
}

/* ------------------------------------------------------------ التعديل اليدوي */
export type Op =
  | { op: "move"; id: string; weekday: number; period_no: number }
  | { op: "teacher"; id: string; teacher_id: string | null }
  | { op: "duty_teacher"; id: string; teacher_id: string };
export type Conflict = { code: string; message: string; teacher?: string | null; classroom?: string | null; room?: string | null; entry_ids?: string[] };
type Row = Record<string, unknown> & { id: string };
export type ChangeResult = {
  error?: string; applied?: boolean; conflicts?: Conflict[]; can_override?: boolean;
  before?: { entries: Row[]; duties: Row[] };
};

const opSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("move"), id: zId, weekday: z.number().int().min(0).max(6), period_no: z.number().int().min(1).max(15) }),
  z.object({ op: z.literal("teacher"), id: zId, teacher_id: zId.nullable() }),
  z.object({ op: z.literal("duty_teacher"), id: zId, teacher_id: zId }),
]);
const changeSchema = z.object({
  version: zId, ops: z.array(opSchema).min(1).max(40), reason: z.string().trim().max(500).optional(),
  dry_run: z.boolean().default(false), action: z.enum(["move", "swap", "teacher", "duty", "undo", "redo"]).default("move"),
});

/** يطبّق تغييرًا ذرّيًا. إن ظهرت تعارضات جديدة لا يُطبَّق إلا بسبب مكتوب وصلاحية التجاوز */
export async function applyChange(input: z.input<typeof changeSchema>): Promise<ChangeResult> {
  const profile = await getProfile();
  if (!profile.can_write) return { error: "لا تملك صلاحية تعديل الجداول" };
  const p = changeSchema.safeParse(input);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "طلب غير صالح" };
  const sb = await createClient();
  const { data, error } = await sb.rpc("apply_schedule_change", {
    p_version: p.data.version, p_ops: p.data.ops, p_reason: p.data.reason ?? "", p_dry_run: p.data.dry_run, p_action: p.data.action,
  });
  if (error) return { error: pgError(error) };
  const r = data as unknown as ChangeResult;
  if (r.applied) revalidatePath("/timetables");
  return r;
}

export type LogRow = { id: string; action: string; created_at: string; actor: string | null; override_reason: string | null; summary: string[] };

/** سجل تغييرات الإصدار بصياغة مقروءة */
export async function getChangeLog(version: string): Promise<{ rows?: LogRow[]; error?: string }> {
  const profile = await getProfile();
  if (!profile.can_write) return { error: "غير مصرح" };
  const sb = await createClient();
  const [log, users, cls, sub, tch, days] = await Promise.all([
    sb.from("schedule_change_log").select("id, action, created_at, actor, before, after, override_reason").eq("version_id", version)
      .order("created_at", { ascending: false }).limit(100),
    sb.from("user_profiles").select("id, full_name"),
    sb.from("classrooms").select("id, name"), sb.from("subjects").select("id, name"), sb.from("teachers").select("id, full_name"),
    Promise.resolve(["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]),
  ]);
  if (log.error) return { error: pgError(log.error) };
  const nm = (xs: { id: string; name?: string; full_name?: string }[] | null) => new Map((xs ?? []).map((x) => [x.id, x.name ?? x.full_name ?? ""]));
  const U = nm(users.data), C = nm(cls.data), S = nm(sub.data), T = nm(tch.data);
  type E = { id: string; classroom_id: string; subject_id: string; teacher_id: string | null; weekday: number; period_no: number };
  type D = { id: string; teacher_id: string; weekday: number };
  const rows = (log.data ?? []).map((l) => {
    const b = (l.before ?? {}) as { entries?: E[]; duties?: D[]; from_name?: string };
    const a = (l.after ?? {}) as { entries?: E[]; duties?: D[] };
    const summary: string[] = [];
    if (l.action === "copy") summary.push(`نسخة من «${b.from_name ?? ""}»`);
    for (const e of b.entries ?? []) {
      const n = (a.entries ?? []).find((x) => x.id === e.id); if (!n) continue;
      const what = `${S.get(e.subject_id)} — ${C.get(e.classroom_id)}`;
      if (n.weekday !== e.weekday || n.period_no !== e.period_no) summary.push(`${what}: ${days[e.weekday]} ح${e.period_no} ← ${days[n.weekday]} ح${n.period_no}`);
      if (n.teacher_id !== e.teacher_id) summary.push(`${what}: المعلم ${T.get(e.teacher_id ?? "") ?? "—"} ← ${T.get(n.teacher_id ?? "") ?? "—"}`);
    }
    for (const d of b.duties ?? []) {
      const n = (a.duties ?? []).find((x) => x.id === d.id);
      if (n && n.teacher_id !== d.teacher_id) summary.push(`مناوبة ${days[d.weekday]}: ${T.get(d.teacher_id)} ← ${T.get(n.teacher_id)}`);
    }
    return { id: l.id, action: l.action, created_at: l.created_at, actor: l.actor ? U.get(l.actor) ?? null : null, override_reason: l.override_reason, summary };
  });
  return { rows };
}
