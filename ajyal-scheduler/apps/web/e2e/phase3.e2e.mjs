// اختبار تكامل للمرحلة الثالثة: محرك الجدولة من الواجهة حتى قاعدة البيانات
// يتطلب: المحرك على ENGINE_URL، والخادم على BASE_URL (بناء الإنتاج)
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { createClient } = require("@supabase/supabase-js");

const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const db = createClient(process.env.E2E_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL, process.env.E2E_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const SHOTS = process.env.SHOTS_DIR;
const results = [];
async function step(name, fn) {
  try { await fn(); results.push(["✓", name]); }
  catch (e) {
    results.push(["✗", name, e.message.split("\n")[0], (e.stack.match(/phase3.e2e.mjs:(\d+)/) ?? [])[1]]);
    if (process.env.FAIL_DIR && globalThis.__page) await globalThis.__page.screenshot({ path: `${process.env.FAIL_DIR}/p3-fail-${results.length}.png`, fullPage: true }).catch(() => {});
  }
}
const browser = await chromium.launch();
async function loginAs(email, password) {
  const ctx = await browser.newContext({ locale: "ar-SA", viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  page.on("dialog", (d) => d.accept());
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email); await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 15000 });
  return { ctx, page };
}
const toast = (p, text) => p.locator("[data-sonner-toast]").filter({ hasText: text }).first().waitFor({ timeout: 10000 });
const one = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };

// تنظيف تشغيلات سابقة
await db.from("schedule_versions").delete().like("name", "E2E%");
await db.from("schedule_runs").delete().filter("params->>version_name", "like", "E2E%");

const admin = await loginAs("admin@ajyal.local", "Admin#2026");
const p = admin.page;
globalThis.__page = p;

await step("الفحص المسبق على البيانات التجريبية: جاهزة", async () => {
  await p.goto(`${BASE}/generate`);
  await p.getByRole("button", { name: "الفحص المسبق" }).click();
  await p.getByText("البيانات جاهزة لإنشاء الجدول").waitFor({ timeout: 30000 });
  await p.getByText("1155 حصة").waitFor();
});

// بيانات مستحيلة: فصل يحتاج حصة زائدة عن المتاح
const cls = await one(db.from("classrooms").select("id, name").order("sort_order").limit(1).single());
const req = await one(db.from("class_subject_requirements").select("id, weekly_periods").eq("classroom_id", cls.id).order("id").limit(1).single());
const restore = () => one(db.from("class_subject_requirements").update({ weekly_periods: req.weekly_periods }).eq("id", req.id).select());

await step("الفحص المسبق يكشف المشكلة ويمنع التشغيل", async () => {
  await one(db.from("class_subject_requirements").update({ weekly_periods: req.weekly_periods + 2 }).eq("id", req.id).select());
  await p.reload();
  await p.getByRole("button", { name: "الفحص المسبق" }).click();
  await p.getByText(`الفصل ${cls.name} يحتاج 37 حصة`).waitFor({ timeout: 30000 });
  assert.ok(await p.getByRole("button", { name: "إنشاء الجدول" }).isDisabled());
});

await step("تشغيل بيانات مستحيلة دون فحص: النتيجة «غير قابل للحل» بالسبب ودون أي إصدار", async () => {
  await p.reload();
  await p.getByLabel("اسم الإصدار").fill("E2E مستحيل");
  await p.getByRole("button", { name: "إنشاء الجدول" }).click();
  await p.waitForURL(/\/generate\/[0-9a-f-]{36}$/, { timeout: 60000 });
  await p.getByText("تعذّر إنشاء الجدول — لم يُحفظ أي جدول ناقص").waitFor();
  await p.getByText(`الفصل ${cls.name} يحتاج 37 حصة`).waitFor();
  const run = await one(db.from("schedule_runs").select("status, version_id").eq("params->>version_name", "E2E مستحيل").single());
  assert.equal(run.status, "infeasible");
  assert.equal(run.version_id, null);
});
await restore();

let runId;
await step("إنشاء الجدول كاملًا: تقدم حي ثم صفحة النتيجة", async () => {
  await p.goto(`${BASE}/generate`);
  await p.getByLabel("اسم الإصدار").fill("E2E الجدول الأول");
  await p.locator("select[name=time_limit]").selectOption("30");
  await p.getByRole("button", { name: "إنشاء الجدول" }).click();
  await p.getByRole("progressbar").waitFor({ timeout: 15000 });
  if (SHOTS) {
    await p.getByText(/حل رقم/).waitFor({ timeout: 60000 }).catch(() => {});
    await p.screenshot({ path: `${SHOTS}/10-generate-progress.png` });
  }
  await p.waitForURL(/\/generate\/[0-9a-f-]{36}$/, { timeout: 180000 });
  runId = p.url().split("/").pop();
  await p.getByText(/^مكتمل/).first().waitFor();
  await p.getByText("درجة العدالة العامة").waitFor();
  await p.getByText("توزيع درجات العدالة").waitFor();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/11-run-result.png`, fullPage: true });
});

await step("قاعدة البيانات: إصدار مسودة بكل الحصص والمناوبات وبلا تعارض", async () => {
  const run = await one(db.from("schedule_runs").select("status, version_id, fairness_score, summary").eq("id", runId).single());
  assert.match(run.status, /^complete/);
  assert.ok(run.fairness_score > 0);
  const v = await one(db.from("schedule_versions").select("id, status, name").eq("id", run.version_id).single());
  assert.equal(v.status, "draft");
  const { count: entries } = await db.from("schedule_entries").select("id", { count: "exact", head: true }).eq("version_id", v.id);
  const { count: duties } = await db.from("duty_assignments").select("id", { count: "exact", head: true }).eq("version_id", v.id);
  assert.equal(entries, 1155);
  assert.equal(duties, 130);
  const conflicts = await one(db.rpc("version_conflicts", { p_version: v.id }));
  assert.equal(conflicts.length, 0, JSON.stringify(conflicts.slice(0, 3)));
  // الحصص المتصلة مرتبطة بمعرّف كتلة واحد لكل حصتين
  const { data: blocks } = await db.from("schedule_entries").select("block_id").eq("version_id", v.id).not("block_id", "is", null);
  const per = {};
  for (const b of blocks) per[b.block_id] = (per[b.block_id] ?? 0) + 1;
  assert.ok(Object.keys(per).length > 0 && Object.values(per).every((n) => n === 2));
});

await step("معاينة جدول المعلم المشترك تعرض حصص المرحلتين ومناوباته", async () => {
  const { data: shared } = await db.from("v_teacher_loads").select("teacher_id, full_name, stage_count").eq("stage_count", 2).limit(1);
  await p.goto(`${BASE}/generate/${runId}?teacher=${shared[0].teacher_id}`);
  await p.getByText(`معاينة: جدول ${shared[0].full_name}`).waitFor();
  // شبكة لكل مرحلة بأوقاتها الفعلية + المناوبات
  const { data: st } = await db.from("stages").select("name");
  for (const s of st) await p.getByRole("heading", { name: s.name }).waitFor();
  await p.getByRole("list", { name: "المناوبات" }).waitFor();
  if (SHOTS) await p.locator("main").screenshot({ path: `${SHOTS}/12-shared-teacher-preview.png` });
});

await step("تعديل وزن قيد تفضيلي يُحفظ", async () => {
  await p.goto(`${BASE}/generate`);
  const w = p.getByLabel(/^وزن تجنب ثلاث حصص/);
  const orig = await w.inputValue();
  await w.fill("45");
  await p.getByRole("button", { name: /^حفظ تجنب ثلاث حصص/ }).click();
  await toast(p, "تم حفظ القاعدة");
  const r = await one(db.from("scheduling_rules").select("weight").eq("code", "avoid_three_consecutive").single());
  assert.equal(r.weight, 45);
  await one(db.from("scheduling_rules").update({ weight: Number(orig) }).eq("code", "avoid_three_consecutive").select());
});

await step("القيد الإلزامي الأساسي لا يمكن تعطيله", async () => {
  await p.goto(`${BASE}/generate`);
  assert.ok(await p.getByLabel(/^تفعيل عدم وجود المعلم في حصتين/).isDisabled());
});

await step("لوحة التحكم تعرض آخر تشغيل", async () => {
  await p.goto(`${BASE}/`);
  await p.getByText(/مكتمل/).first().waitFor();
});

const viewer = await loginAs("viewer@ajyal.local", "Viewer#2026");
await step("المشاهد لا يصل إلى إنشاء الجدول ولا إلى متابعة التشغيل", async () => {
  const v = viewer.page;
  await v.goto(`${BASE}/generate`); assert.equal(new URL(v.url()).pathname, "/");
  assert.equal((await v.request.get(`${BASE}/api/runs/${runId}`)).status(), 403);
});

await browser.close();
for (const r of results) console.log(r.join("  "));
const failed = results.filter((r) => r[0] === "✗").length;
console.log(`\n${results.length - failed}/${results.length} نجح`);
process.exit(failed ? 1 : 0);
