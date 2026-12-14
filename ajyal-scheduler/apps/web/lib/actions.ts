import "server-only";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { getProfile, type Profile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok?: boolean; message?: string; error?: string; id?: string };
type Supa = Awaited<ReturnType<typeof createClient>>;

/** ترجمة أخطاء PostgreSQL إلى رسائل عربية واضحة */
export function pgError(e: { code?: string; message?: string; details?: string } | null | undefined): string {
  if (!e) return "خطأ غير متوقع";
  const arabic = /[؀-ۿ]/.test(e.message ?? "");
  switch (e.code) {
    case "23505": return "القيمة مكررة: يوجد سجل بنفس الرمز أو الاسم";
    case "23503": return "لا يمكن الحذف أو الحفظ: السجل مرتبط ببيانات أخرى";
    case "23P01": return "تداخل في الأوقات مع فترة أخرى في اليوم نفسه";
    case "23514": return arabic ? e.message! : "القيمة لا تحقق قيود البيانات (تحقق من الأرقام والحدود)";
    case "23502": return "حقل مطلوب ناقص";
    case "42501": return arabic ? e.message! : "لا تملك صلاحية تنفيذ هذه العملية";
    case "22007": case "22008": return "صيغة الوقت أو التاريخ غير صحيحة";
    default: return arabic ? e.message! : `تعذر تنفيذ العملية (${e.message ?? e.code})`;
  }
}

/** FormData → كائن، مع جمع الحقول المتعددة (checkbox) في مصفوفات */
export function formToObject(fd: FormData, arrays: string[] = []): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const k of new Set(fd.keys())) {
    if (k.startsWith("$ACTION")) continue;
    o[k] = arrays.includes(k) ? fd.getAll(k).map(String) : fd.get(k);
  }
  for (const a of arrays) if (!(a in o)) o[a] = [];
  return o;
}

/**
 * غلاف موحّد لعمليات الكتابة: صلاحية + تحقق Zod + تنفيذ + إعادة تحميل الصفحات
 */
export async function mutate<S extends z.ZodType>(
  fd: FormData | Record<string, unknown>,
  schema: S,
  run: (data: z.infer<S>, supabase: Supa, profile: Profile) => Promise<ActionResult | { error: unknown } | void>,
  opts: { arrays?: string[]; revalidate?: string[]; success?: string; permission?: (p: Profile) => boolean } = {},
): Promise<ActionResult> {
  const profile = await getProfile();
  if (!(opts.permission ?? ((p: Profile) => p.can_write))(profile)) return { error: "لا تملك صلاحية تعديل البيانات" };
  const raw = fd instanceof FormData ? formToObject(fd, opts.arrays) : fd;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" };
  const supabase = await createClient();
  try {
    const r = await run(parsed.data, supabase, profile);
    if (r && "error" in r && r.error) {
      return { error: typeof r.error === "string" ? r.error : pgError(r.error as never) };
    }
    for (const p of opts.revalidate ?? []) revalidatePath(p);
    return { ok: true, message: opts.success ?? "تم الحفظ", ...(r as ActionResult | undefined) };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // redirect/notFound
    return { error: pgError(e as never) };
  }
}

/** يرمي الخطأ ليُلتقط في mutate */
export function must<T>(r: { data: T; error: unknown }): NonNullable<T> {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
}
