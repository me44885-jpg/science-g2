import { env } from "@/lib/env";

export const DEFAULT_LOGO = "/brand/logo.webp";
const PUBLIC = "/storage/v1/object/public/";

/**
 * عنوان الشعار كما يراه المتصفح. الشعارات المرفوعة تُخدم عبر التطبيق نفسه (/files/…)،
 * لأن خادم المدرسة لا يكشف Supabase للأجهزة. يقبل الروابط القديمة الكاملة ويحوّلها.
 */
export function logoUrl(stored?: string | null): string {
  if (!stored) return DEFAULT_LOGO;
  if (stored.startsWith("/files/") || stored.startsWith("/brand/")) return stored;
  const i = stored.indexOf(PUBLIC);
  if (i >= 0) return "/files/" + stored.slice(i + PUBLIC.length);
  return DEFAULT_LOGO;
}

/** عنوان الملف داخل الشبكة (للخادم فقط) */
export function storageUrl(appPath: string): string {
  return env.supabaseUrl() + PUBLIC + appPath.replace(/^\/files\//, "");
}
