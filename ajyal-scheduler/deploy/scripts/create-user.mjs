// ينشئ حسابًا عبر خدمة الدخول الداخلية. يُشغَّل داخل حاوية web:
//   node create-user.mjs <email> <password> [admin|scheduler|viewer] [الاسم]
const [email, password, role = "admin", name] = process.argv.slice(2);
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const h = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
const r = await fetch(`${url}/auth/v1/admin/users`, { method: "POST", headers: h,
  body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: name ?? email.split("@")[0] } }) });
const u = await r.json();
if (!r.ok) { console.error("✗", u.msg ?? u.message ?? u.error_description ?? JSON.stringify(u)); process.exit(1); }
const p = await fetch(`${url}/rest/v1/user_profiles?id=eq.${u.id}`, { method: "PATCH", headers: h, body: JSON.stringify({ role_code: role }) });
if (!p.ok) { console.error("✗ تعذر تعيين الدور:", await p.text()); process.exit(1); }
console.log(`✓ ${email} (${role})`);
