// اختبار المرحلة السادسة على تثبيت جديد لخادم المدرسة (بلا بيانات تجريبية):
// أول دخول للمدير، تطبيق بلا عام دراسي، إنشاء العام الأول، رفع شعار يُخدم عبر التطبيق، حماية مسار الملفات
// التشغيل: BASE_URL=http://127.0.0.1:8088 ADMIN_EMAIL=… ADMIN_PASSWORD=… node e2e/phase6.e2e.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:8088";
const EMAIL = process.env.ADMIN_EMAIL, PASSWORD = process.env.ADMIN_PASSWORD;
const SHOTS = process.env.SHOTS_DIR;
const results = [];
async function step(name, fn) {
  try { await fn(); results.push(["✓", name]); }
  catch (e) { results.push(["✗", name, e.message.split("\n")[0]]); }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: "ar-SA", viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

await step("أول دخول لمدير النظام في تثبيت جديد", async () => {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", EMAIL);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 15000 });
});

await step("الصفحات تعمل قبل إنشاء أي عام دراسي", async () => {
  for (const p of ["/", "/stages", "/teachers", "/classrooms", "/generate", "/timetables", "/reports", "/settings", "/settings/years"]) {
    const r = await page.goto(BASE + p);
    assert.ok(r.status() < 500, `${p} → ${r.status()}`);
    assert.equal(await page.locator("text=Application error").count(), 0, p);
  }
  assert.deepEqual(errors, []);
});

await step("إنشاء العام الدراسي الأول (فارغ) ويصبح الحالي", async () => {
  await page.goto(`${BASE}/settings/years`);
  await page.fill("#name", "1448/1449هـ");
  await page.fill("#starts_on", "2026-08-23");
  await page.fill("#ends_on", "2027-06-10");
  await page.selectOption("#copy_from", "");
  await page.click("[data-testid=new-year] button[type=submit]");
  await page.locator('[data-year="1448/1449هـ"]', { hasText: "الحالي" }).waitFor({ timeout: 15000 });
  await page.goto(`${BASE}/`);
  await page.getByText("1448/1449هـ").first().waitFor();
});

await step("صفحة المراحل تعمل في العام الجديد", async () => {
  await page.goto(`${BASE}/settings/years`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/26-years.png` });
  await page.goto(`${BASE}/stages`);
  assert.equal(await page.locator("text=Application error").count(), 0);
});

let logoSrc = "";
await step("رفع شعار يُخدم عبر التطبيق (/files) لا من خادم قاعدة البيانات", async () => {
  await page.goto(`${BASE}/settings`);
  await page.setInputFiles("#logo-school", path.resolve("public/brand/logo.webp"));
  await page.locator("#logo-school").locator("xpath=ancestor::form").locator("button[type=submit]").click();
  await page.getByText("تم رفع الشعار").waitFor({ timeout: 15000 });
  await page.reload();
  logoSrc = await page.locator('img[alt="شعار المدرسة"]').first().getAttribute("src");
  assert.match(logoSrc, /\/files\/branding\//);
  const raw = decodeURIComponent(logoSrc.includes("url=") ? new URL(logoSrc, BASE).searchParams.get("url") : logoSrc);
  const r = await page.request.get(BASE + raw);
  assert.equal(r.status(), 200);
  assert.match(r.headers()["content-type"], /image\//);
});

await step("مسار الملفات لا يقبل غير الشعارات", async () => {
  for (const p of ["/files/branding/../../etc/passwd", "/files/other/x.png", "/files/branding/abc/x.exe"]) {
    const r = await page.request.get(BASE + p, { maxRedirects: 0 });
    assert.ok([404, 307, 308].includes(r.status()), `${p} → ${r.status()}`);
  }
});

await step("التسجيل الذاتي معطّل في خدمة الدخول", async () => {
  const r = await page.request.post(`${BASE}/auth/v1/signup`, { data: { email: "x@y.z", password: "12345678" }, maxRedirects: 0 });
  assert.ok(r.status() !== 200, "لا يُكشف /auth/v1 عبر التطبيق");
});

await browser.close();
for (const r of results) console.log(r.join("  "));
const failed = results.filter((r) => r[0] === "✗").length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
