import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  full_name: string;
  role_code: "admin" | "scheduler" | "viewer";
  role_name: string;
  school_id: string;
  school_name: string;
  logo_path: string | null;
  can_write: boolean;
  can_approve: boolean;
  can_manage_users: boolean;
  can_override: boolean;
};

/** طبقة الوصول للبيانات: قراءة المستخدم الحالي مرة واحدة لكل طلب */
export const getProfile = cache(async (): Promise<Profile> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login");
  const { data, error } = await supabase.rpc("my_profile");
  if (error || !data) redirect("/login?error=profile");
  return data as unknown as Profile;
});

export async function requirePermission(check: (p: Profile) => boolean): Promise<Profile> {
  const p = await getProfile();
  if (!check(p)) redirect("/?error=forbidden");
  return p;
}

export const getCurrentYear = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("academic_years").select("id, name, is_demo").eq("is_current", true).maybeSingle();
  return data;
});
