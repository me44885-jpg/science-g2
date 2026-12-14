"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok?: boolean; message?: string; error?: string };

const schoolSchema = z.object({
  name: z.string().trim().min(3, "اسم المدرسة مطلوب"),
  short_name: z.string().trim().optional(),
  ministry_line: z.string().trim().optional(),
  stage_line: z.string().trim().optional(),
  footer_slogan: z.string().trim().optional(),
  principal_title: z.string().trim().optional(),
  principal_name: z.string().trim().optional(),
});

export async function updateSchool(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const profile = await requirePermission((p) => p.role_code === "admin");
  const parsed = schoolSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: school } = await supabase.from("schools").select("branding").eq("id", profile.school_id).single();
  const { name, short_name, ...branding } = parsed.data;
  const { error } = await supabase.from("schools").update({
    name, short_name: short_name || null,
    branding: { ...(school?.branding as object ?? {}), ...branding },
  }).eq("id", profile.school_id);
  if (error) return { error: "تعذر حفظ الإعدادات: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true, message: "تم حفظ بيانات المدرسة" };
}

const MAX_LOGO = 2 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

export async function uploadLogo(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const profile = await requirePermission((p) => p.role_code === "admin");
  const file = fd.get("logo");
  const slot = String(fd.get("slot") ?? "school");   // school | header
  if (!(file instanceof File) || file.size === 0) return { error: "اختر ملف صورة" };
  if (!TYPES.includes(file.type)) return { error: "الصيغ المسموحة: PNG أو JPG أو WEBP أو SVG" };
  if (file.size > MAX_LOGO) return { error: "حجم الصورة يتجاوز 2 ميجابايت" };
  const supabase = await createClient();
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
  const path = `${profile.school_id}/${slot}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("branding").upload(path, file, { contentType: file.type, upsert: true });
  if (error) return { error: "تعذر رفع الصورة: " + error.message };
  const url = supabase.storage.from("branding").getPublicUrl(path).data.publicUrl;
  if (slot === "school") {
    await supabase.from("schools").update({ logo_path: url }).eq("id", profile.school_id);
  } else {
    const { data: school } = await supabase.from("schools").select("branding").eq("id", profile.school_id).single();
    const b = (school?.branding ?? {}) as { header_logos?: string[] };
    await supabase.from("schools").update({
      branding: { ...b, header_logos: [...(b.header_logos ?? []), url] },
    }).eq("id", profile.school_id);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "تم رفع الشعار" };
}

export async function removeHeaderLogo(url: string): Promise<ActionResult> {
  const profile = await requirePermission((p) => p.role_code === "admin");
  const supabase = await createClient();
  const { data: school } = await supabase.from("schools").select("branding").eq("id", profile.school_id).single();
  const b = (school?.branding ?? {}) as { header_logos?: string[] };
  await supabase.from("schools").update({
    branding: { ...b, header_logos: (b.header_logos ?? []).filter((u) => u !== url) },
  }).eq("id", profile.school_id);
  revalidatePath("/settings");
  return { ok: true, message: "تم حذف الشعار" };
}

export async function deleteDemoData(): Promise<ActionResult> {
  await requirePermission((p) => p.role_code === "admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_demo_data");
  if (error) return { error: "تعذر حذف البيانات التجريبية: " + error.message };
  revalidatePath("/", "layout");
  const d = data as { teachers: number };
  return { ok: true, message: `حُذفت البيانات التجريبية (${d.teachers} معلم)` };
}
