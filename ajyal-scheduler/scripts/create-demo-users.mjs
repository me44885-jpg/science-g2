// ينشئ حسابات تجريبية محلية للأدوار الثلاثة (للتطوير والاختبار فقط)
// الاستخدام: node scripts/create-demo-users.mjs
import { createClient } from "../apps/web/node_modules/@supabase/supabase-js/dist/index.mjs";

const url = process.env.SUPABASE_URL ?? "http://127.0.0.1:55321";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!key) { console.error("SUPABASE_SERVICE_ROLE_KEY مطلوب (من: npx supabase status)"); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });

const users = [
  { email: "admin@ajyal.local", password: "Admin#2026", full_name: "مدير النظام", role: "admin" },
  { email: "scheduler@ajyal.local", password: "Sched#2026", full_name: "مسؤول الجدولة", role: "scheduler" },
  { email: "viewer@ajyal.local", password: "Viewer#2026", full_name: "مستخدم مشاهد", role: "viewer" },
];
for (const u of users) {
  const { data, error } = await sb.auth.admin.createUser({
    email: u.email, password: u.password, email_confirm: true, user_metadata: { full_name: u.full_name },
  });
  if (error && !/already/i.test(error.message)) { console.error(u.email, error.message); continue; }
  const id = data?.user?.id ?? (await sb.auth.admin.listUsers()).data.users.find((x) => x.email === u.email)?.id;
  await sb.from("user_profiles").update({ role_code: u.role }).eq("id", id);
  console.log(`✓ ${u.email} (${u.role})`);
}
