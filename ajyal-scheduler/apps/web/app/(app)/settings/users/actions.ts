"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import type { ActionResult } from "../actions";

const ROLES = ["admin", "scheduler", "viewer"] as const;

const createSchema = z.object({
  full_name: z.string().trim().min(3, "الاسم مطلوب"),
  email: z.email("بريد إلكتروني غير صحيح"),
  password: z.string().min(8, "كلمة المرور 8 أحرف على الأقل"),
  role_code: z.enum(ROLES),
});

export async function createUser(_: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission((p) => p.can_manage_users);
  const parsed = createSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, full_name, role_code } = parsed.data;
  // إنشاء الحساب يتطلب مفتاح الخدمة (على الخادم فقط)
  const admin = createServiceClient();
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name },
  });
  if (error || !data.user) {
    return { error: error?.message.includes("already") ? "البريد مسجل مسبقًا" : "تعذر إنشاء المستخدم" };
  }
  // تعيين الدور بصلاحيات المدير الحالي (يمر عبر RLS ويُسجل في سجل العمليات)
  const supabase = await createClient();
  const { error: e2 } = await supabase.from("user_profiles").update({ role_code }).eq("id", data.user.id);
  if (e2) return { error: "أُنشئ الحساب لكن تعذر تعيين الدور: " + e2.message };
  revalidatePath("/settings/users");
  return { ok: true, message: `تم إنشاء حساب ${full_name}` };
}

export async function updateUser(id: string, patch: { role_code?: string; is_active?: boolean }): Promise<ActionResult> {
  const me = await requirePermission((p) => p.can_manage_users);
  if (patch.role_code && !ROLES.includes(patch.role_code as (typeof ROLES)[number])) return { error: "دور غير صالح" };
  if (id === me.id && patch.is_active === false) return { error: "لا يمكنك تعطيل حسابك" };
  const supabase = await createClient();
  const { error } = await supabase.from("user_profiles").update(patch).eq("id", id);
  if (error) return { error: error.message.includes("آخر مدير") ? "لا يمكن إزالة آخر مدير للنظام" : error.message };
  revalidatePath("/settings/users");
  return { ok: true, message: "تم تحديث المستخدم" };
}
