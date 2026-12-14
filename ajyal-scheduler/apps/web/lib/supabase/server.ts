import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { env } from "@/lib/env";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    env.supabaseUrl(),
    env.anonKey(),
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // يُستدعى من Server Component: الـ proxy يتولى تحديث الجلسة
          }
        },
      },
    },
  );
}

/** عميل بصلاحية الخدمة — للعمليات الإدارية على الخادم فقط (إنشاء المستخدمين) */
export function createServiceClient() {
  return createAdminClient<Database>(
    env.supabaseUrl(),
    env.serviceKey(),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
