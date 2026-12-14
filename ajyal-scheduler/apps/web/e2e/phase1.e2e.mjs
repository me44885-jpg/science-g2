// اختبار تكامل للمرحلة الأولى: الدخول، لوحة التحكم، الصلاحيات، المستخدمون، السجل
// التشغيل: BASE_URL=http://127.0.0.1:3000 node e2e/phase1.e2e.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const SHOTS = process.env.SHOTS_DIR;
const results = [];
async function step(name, fn) {
  try { await fn(); results.push(["✓", name]); }
  catch (e) { results.push(["✗", name, e.message.split("\n")[0]]); }
}

const browser = await chromium.launch();
async function loginAs(email, password) {
  const ctx = await browser.newContext({ locale: "ar-SA", viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 15000 });
  return { ctx, page };
}

await step("غير المسجل يُحوَّل إلى صفحة الدخول", async () => {
  const page = await browser.newPage();
  await page.goto(`${BASE}/teachers`);
  assert.match(page.url(), /\/login\?next=%2Fteachers/);
  assert.equal(await page.getAttribute("html", "dir"), "rtl");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/01-login.png` });
  await page.close();
});

await step("بيانات دخول خاطئة تعرض رسالة واضحة", async () => {
  const page = await browser.newPage();
  await page.goto(`${BASE}/login`);
  await page.fill("#email", "admin@ajyal.local");
  await page.fill("#password", "wrong-password");
  await page.click("button[type=submit]");
  await page.getByRole("alert").filter({ hasText: "بيانات الدخول غير صحيحة" }).waitFor();
  await page.close();
});

const admin = await loginAs("admin@ajyal.local", "Admin#2026");
await step("لوحة التحكم تعرض أرقامًا حقيقية من قاعدة البيانات", async () => {
  const p = admin.page;
  await p.getByText("المعلمون", { exact: true }).first().waitFor();
  const body = await p.textContent("main");
  assert.ok(body.includes("58"), "عدد المعلمين 58");
  assert.ok(body.includes("33"), "عدد الفصول 33");
  assert.ok(body.includes("1,155") || body.includes("1155"), "الحصص الأسبوعية 1155");
  assert.ok(body.includes("4 مشتركون بين المراحل"), "المعلمون المشتركون");
  assert.ok(body.includes("130"), "خانات المناوبة الأسبوعية 130");
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/02-dashboard.png`, fullPage: true });
});

await step("المدير يرى الإعدادات وإدارة المستخدمين وسجل العمليات", async () => {
  const p = admin.page;
  await p.goto(`${BASE}/settings`);
  await p.getByText("بيانات المدرسة والترويسة").waitFor();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/03-settings.png`, fullPage: true });
  await p.goto(`${BASE}/settings/users`);
  await p.getByRole("cell", { name: /مسؤول الجدولة/ }).first().waitFor();
  await p.goto(`${BASE}/audit`);
  await p.getByText("سجل العمليات").first().waitFor();
});

await step("المدير يحفظ بيانات المدرسة ويُسجَّل التعديل", async () => {
  const p = admin.page;
  await p.goto(`${BASE}/settings`);
  await p.fill("#principal_name", "مدير المدارس (اختبار)");
  await p.getByRole("button", { name: "حفظ" }).click();
  await p.getByText("تم حفظ بيانات المدرسة").waitFor();
  await p.goto(`${BASE}/audit?table=schools`);
  await p.getByText(/الهوية والترويسة/).first().waitFor();
});

await step("المدير ينشئ مستخدمًا جديدًا بدور مشاهد", async () => {
  const p = admin.page;
  await p.goto(`${BASE}/settings/users`);
  await p.getByRole("button", { name: "مستخدم جديد" }).click();
  await p.fill("#full_name", "مستخدم اختبار");
  await p.fill("input[name=email]", `e2e-${Date.now()}@ajyal.local`);
  await p.fill("input[name=password]", "Test#12345");
  await p.getByRole("button", { name: "إنشاء" }).click();
  await p.getByText("تم إنشاء حساب مستخدم اختبار").waitFor();
});
await admin.ctx.close();

const viewer = await loginAs("viewer@ajyal.local", "Viewer#2026");
await step("المشاهد لا يصل إلى الإعدادات ولا تظهر له روابطها", async () => {
  const p = viewer.page;
  assert.equal(await p.getByRole("link", { name: "الإعدادات" }).count(), 0);
  assert.equal(await p.getByRole("link", { name: "إنشاء الجدول الذكي" }).count(), 0);
  await p.goto(`${BASE}/settings`);
  await p.waitForURL(/\/\?error=forbidden/);
});
await viewer.ctx.close();

const sched = await loginAs("scheduler@ajyal.local", "Sched#2026");
await step("مسؤول الجدولة يرى زر إنشاء الجدول ولا يرى إدارة المستخدمين", async () => {
  const p = sched.page;
  await p.getByRole("link", { name: "إنشاء الجدول الذكي" }).first().waitFor();
  assert.equal(await p.getByRole("link", { name: "المستخدمون والصلاحيات" }).count(), 0);
});
await step("الواجهة متجاوبة على الجوال", async () => {
  const p = sched.page;
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`${BASE}/`);
  await p.getByRole("button", { name: "فتح القائمة" }).click();
  await p.getByRole("link", { name: "المعلمون" }).first().waitFor();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/04-mobile-menu.png` });
});
await sched.ctx.close();
await browser.close();

for (const r of results) console.log(r.join("  "));
const failed = results.filter((r) => r[0] === "✗").length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
