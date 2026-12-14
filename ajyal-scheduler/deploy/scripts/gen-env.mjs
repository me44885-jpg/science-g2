// يولّد ملف .env بأسرار عشوائية لهذا الخادم (كلمة مرور قاعدة البيانات، مفتاح JWT، المفاتيح، مفتاح المحرك)
// يُشغَّل من install.sh داخل حاوية Node، فلا يحتاج الخادم إلى أي برنامج غير Docker.
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

const out = process.argv[2] ?? ".env";
if (existsSync(out)) { console.error(`${out} موجود: لن يُستبدل (الأسرار مرتبطة بالبيانات الحالية)`); process.exit(1); }
const site = process.argv[3] ?? "http://localhost";
const port = process.argv[4] ?? "80";

const b64 = (x) => Buffer.from(x).toString("base64url");
const hex = (n) => randomBytes(n).toString("hex");
const secret = hex(32);
const jwt = (role) => {
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify({ role, iss: "supabase", iat: now, exp: now + 20 * 365 * 24 * 3600 }));
  return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
};

writeFileSync(out, `# أُنشئ تلقائيًا بواسطة install.sh — احتفظ بنسخة منه في مكان آمن ولا تشاركه.
# فقدان هذا الملف يعني تعذر تشغيل البيانات الحالية.
POSTGRES_PASSWORD=${hex(24)}
JWT_SECRET=${secret}
ANON_KEY=${jwt("anon")}
SERVICE_ROLE_KEY=${jwt("service_role")}
ENGINE_API_KEY=${hex(24)}

# عنوان التطبيق كما يكتبه المستخدمون في المتصفح، والمنفذ
SITE_URL=${site}
APP_PORT=${port}
TZ=Asia/Riyadh

# النسخ الاحتياطي اليومي: الساعة (0-23) وعدد الأيام المحفوظة
BACKUP_HOUR=22
BACKUP_KEEP_DAYS=30
`, { mode: 0o600 });
console.log(`✓ أُنشئ ${out}`);
