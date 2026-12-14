"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

const schema = z.object({
  email: z.email("أدخل بريدًا إلكترونيًا صحيحًا"),
  password: z.string().min(6, "كلمة المرور 6 أحرف على الأقل"),
  next: z.string().optional(),
});

export type LoginState = { error?: string; email?: string; fieldErrors?: Partial<Record<"email" | "password", string>> };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fe: LoginState["fieldErrors"] = {};
    for (const i of parsed.error.issues) fe[i.path[0] as "email" | "password"] = i.message;
    return { fieldErrors: fe, email: String(formData.get("email") ?? "") };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email, password: parsed.data.password,
  });
  if (error) return { error: "بيانات الدخول غير صحيحة", email: parsed.data.email };
  redirect(safeNext(parsed.data.next));
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
