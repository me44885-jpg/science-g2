// اختبار تكامل للمرحلة الرابعة: عرض الجداول وطباعتها، الإصدارات، والتعديل اليدوي
// يتطلب: إصدارًا واحدًا على الأقل (يُنشئه اختبار المرحلة الثالثة)، والخادم على BASE_URL (بناء الإنتاج)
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
    results.push(["✗", name, e.message.split("\n")[0], (e.stack.match(/phase4.e2e.mjs:(\d+)/) ?? [])[1]]);
    if (process.env.FAIL_DIR && globalThis.__page) await globalThis.__page.screenshot({ path: `${process.env.FAIL_DIR}/p4-fail-${results.length}.png`, fullPage: true }).catch(() => {});
  }
}
const browser = await chromium.launch();
async function loginAs(email, password) {
  const ctx = await browser.newContext({ locale: "ar-SA", viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  page.on("dialog", (d) => d.accept());
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email); await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 15000 });
  return { ctx, page };
}
const toast = (p, text) => p.locator("[data-sonner-toast]").filter({ hasText: text }).first().waitFor({ timeout: 15000 });
const one = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
const shot = async (p, name, el) => { if (SHOTS) await (el ?? p).screenshot({ path: `${SHOTS}/${name}.png`, ...(el ? {} : { fullPage: false }) }); };

// تنظيف تشغيلات سابقة لهذا الاختبار
await db.from("schedule_versions").delete().like("name", "E2E4%");
const base = (await one(db.from("schedule_versions").select("id, name, status").neq("status", "archived").order("created_at").limit(1)))[0];
if (!base) { console.error("لا يوجد إصدار؛ شغّل اختبار المرحلة الثالثة أولًا"); process.exit(1); }
const [{ count: entryCount }, classes] = await Promise.all([
  db.from("schedule_entries").select("id", { count: "exact", head: true }).eq("version_id", base.id),
  one(db.from("classrooms").select("id, name")),
]);

const admin = await loginAs("admin@ajyal.local", "Admin#2026");
const p = admin.page; globalThis.__page = p;

await step("عرض جدول الفصل بالترويسة واسم المدير ورموز المواد", async () => {
  await p.goto(`${BASE}/timetables?v=${base.id}&view=class`);
  const sheet = p.locator("[data-sheet]").first();
  await sheet.getByRole("heading", { name: /جدول الفصل/ }).waitFor();
  await sheet.locator(".sheet-foot .sign b").filter({ hasText: /\S/ }).waitFor();
  assert.ok(await sheet.locator(".sicon").count() > 20, "رموز المواد ظاهرة");
  await shot(p, "13-class-sheet", sheet);
});

await step("التنقل بين أنواع العرض كلها", async () => {
  for (const [tab, heading] of [["المعلم", /جدول المعلم/], ["العام للفصول", /الجدول العام للفصول/], ["العام للمعلمين", /الجدول العام للمعلمين/],
    ["المناوبات", /مناوب/], ["التوقيت", /التوقيت الزمني/], ["الغرف", /جدول/]]) {
    await p.getByRole("tab", { name: tab }).click();
    await p.locator("[data-sheet] h1").filter({ hasText: heading }).first().waitFor({ timeout: 20000 });
  }
  await p.getByRole("tab", { name: "المدرسة (شامل)" }).click();
  await p.waitForFunction(() => document.querySelectorAll("[data-sheet]").length >= 2);
});

await step("جدول المعلم المشترك: شبكة لكل مرحلة", async () => {
  const shared = (await one(db.from("teacher_stage_assignments").select("teacher_id"))).reduce((m, r) => m.set(r.teacher_id, (m.get(r.teacher_id) ?? 0) + 1), new Map());
  const tid = [...shared].find(([, n]) => n > 1)?.[0];
  await p.goto(`${BASE}/timetables?v=${base.id}&view=teacher&id=${tid}`);
  const sheet = p.locator("[data-sheet]").first();
  await sheet.getByText(/^مشترك:/).waitFor();
  assert.equal(await sheet.locator("table.tt").count(), 2);
  await shot(p, "14-shared-teacher", sheet);
});

await step("طباعة كل الفصول: ورقة A4 لكل فصل", async () => {
  await p.goto(`${BASE}/print/${base.id}?view=class&all=1`);
  await p.waitForSelector("[data-sheet]");
  assert.equal(await p.locator("[data-sheet]").count(), classes.length);
  await p.emulateMedia({ media: "print" });
  assert.equal(await p.locator(".no-print").first().isVisible(), false, "شريط الطباعة يختفي عند الطباعة");
  const pdf = await p.pdf({ format: "A4", landscape: true, printBackground: true, preferCSSPageSize: true });
  const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  assert.equal(pages, classes.length, `صفحات PDF = ${pages}`);
  await p.emulateMedia({ media: "screen" });
});

await step("ورقة المناوبات بالمشرفين والتعليمات", async () => {
  await p.goto(`${BASE}/print/${base.id}?view=duty&all=1`);
  const s = p.locator("[data-sheet]").first();
  await s.getByText("تعليمات المناوبة").waitFor();
  assert.ok(await s.locator(".who span").count() > 20);
  await shot(p, "15-duty-sheet", s);
});

let copyId;
await step("نسخة قابلة للتعديل من صفحة الإصدارات", async () => {
  await p.goto(`${BASE}/versions`);
  await p.locator(`[data-version="${base.name}"]`).getByRole("button", { name: /^(نسخة|استعادة كنسخة):/ }).click();
  await p.fill("#cp-name", "E2E4 نسخة التعديل");
  await p.getByRole("button", { name: "إنشاء النسخة" }).click();
  await p.waitForURL(/\/versions\/[0-9a-f-]+\/edit$/, { timeout: 20000 });
  copyId = p.url().split("/").at(-2);
  const { count } = await db.from("schedule_entries").select("id", { count: "exact", head: true }).eq("version_id", copyId);
  assert.equal(count, entryCount);
});

const pos = async (id) => one(db.from("schedule_entries").select("weekday, period_no, teacher_id, is_override, override_reason").eq("id", id).single());

let movedId, from;
await step("النقل بالنقر: تلميح الخانات المتاحة ثم التطبيق", async () => {
  await p.waitForSelector("[data-entry]");
  const first = p.locator("[data-entry]").first();
  movedId = await first.getAttribute("data-entry");
  from = await pos(movedId);
  await first.click();
  assert.ok(await p.locator("td.slot.ok").count() > 0, "توجد خانات متاحة");
  await shot(p, "16-editor-hints");
  const target = p.locator("td.slot.ok").first();
  const [d, n] = (await target.getAttribute("data-slot")).split("-").map(Number);
  await target.click();
  await toast(p, /^(نقل|تبديل)/);
  const now = await pos(movedId);
  assert.deepEqual([now.weekday, now.period_no], [d, n]);
});

await step("التراجع ثم الإعادة", async () => {
  await p.getByRole("button", { name: "تراجع" }).click();
  await toast(p, /^تراجع/);
  assert.deepEqual(Object.values(await pos(movedId)).slice(0, 2), [from.weekday, from.period_no]);
  await p.getByRole("button", { name: "إعادة" }).click();
  await toast(p, /^إعادة/);
  assert.notDeepEqual(Object.values(await pos(movedId)).slice(0, 2), [from.weekday, from.period_no]);
});

await step("السحب والإفلات (وإن رفض الخادم الموضع تظهر نافذة التحذير)", async () => {
  // حصة مفردة (الحصة المتصلة تُنقل كاملة فيختلف موضعها النهائي عن الخانة المستهدفة)
  const src = p.locator("[data-entry]:not(.dbl)").nth(3);
  const id = await src.getAttribute("data-entry");
  const before = await pos(id);
  await src.click();
  const slots = await p.locator("td.slot.ok").evaluateAll((ts) => ts.map((t) => t.dataset.slot));
  await src.click();
  let done = null, warned = 0;
  for (const slot of slots.slice(0, 6)) {
    await p.locator(`[data-entry="${id}"]`).dragTo(p.locator(`td[data-slot="${slot}"]`));
    const r = await Promise.race([
      (async () => { for (let i = 0; i < 60; i++) { const q = await pos(id); if (`${q.weekday}-${q.period_no}` === slot) return "ok"; await new Promise((r) => setTimeout(r, 250)); } return "timeout"; })(),
      p.getByRole("dialog").waitFor({ timeout: 16000 }).then(() => "dialog", () => "none"),
    ]);
    if (r !== "ok" && r !== "dialog") continue; // إشعار سابق غطّى الخانة: جرّب التالية
    if (r === "dialog") { warned++; await p.getByRole("dialog").getByRole("button", { name: "إلغاء" }).click(); continue; }
    done = slot; break;
  }
  assert.ok(done, `لم ينجح أي إفلات (${warned} تحذير)`);
  await p.waitForTimeout(500);
  const after = await pos(id);
  assert.equal(`${after.weekday}-${after.period_no}`, done, `من ${before.weekday}-${before.period_no}`);
});

await step("تعارض إلزامي: نافذة تحذير ثم تجاوز إداري مسبب", async () => {
  await p.getByRole("tab", { name: "حسب المعلم" }).click();
  await p.waitForSelector("[data-entry]");
  const src = p.locator("[data-entry]").first();
  const id = await src.getAttribute("data-entry");
  await src.click();
  const bad = p.locator("td.slot.no[title*='المعلم']").first();
  assert.ok(await bad.count(), "خانة متعارضة معلَّمة");
  await bad.click();
  const dlg = p.getByRole("dialog");
  await dlg.getByText("التغيير يسبب تعارضًا إلزاميًا").waitFor();
  await shot(p, "17-editor-conflict");
  await dlg.getByLabel(/تجاوز إداري/).fill("اختبار آلي للتجاوز الإداري");
  await dlg.getByRole("button", { name: "تطبيق مع التجاوز" }).click();
  await toast(p, /تجاوز إداري مسجَّل/);
  const r = await pos(id);
  assert.equal(r.is_override, true);
  assert.equal(r.override_reason, "اختبار آلي للتجاوز الإداري");
});

await step("تغيير معلم الحصة من المؤهلين فقط", async () => {
  await p.getByRole("tab", { name: "حسب الفصل" }).click();
  await p.locator("[data-entry]").nth(1).click();
  const sel = p.locator("#ed-teacher");
  const opts = await sel.locator("option").evaluateAll((os) => os.map((o) => ({ v: o.value, t: o.textContent, s: o.selected })));
  const id = await p.locator("[data-entry]").nth(1).getAttribute("data-entry");
  const cur = await pos(id);
  const pick = opts.find((o) => !o.s && o.v && !o.t.includes("⚠"));
  if (!pick) return; // لا بديل متفرغ لهذه المادة
  await sel.selectOption(pick.v);
  await toast(p, /^معلم/);
  assert.equal((await pos(id)).teacher_id, pick.v);
  assert.notEqual(cur.teacher_id, pick.v);
});

await step("تعديل مناوب", async () => {
  await p.getByRole("tab", { name: "المناوبات" }).click();
  const sel = p.locator("select[aria-label^='مناوب']").first();
  const opt = await sel.locator("option:not(:checked)").evaluateAll((os) => os.filter((o) => !o.textContent.includes("⚠")).map((o) => o.value)[0]);
  await sel.selectOption(opt);
  await toast(p, /^مناوبة/);
});

await step("سجل التغييرات يعرض القيم قبل وبعد والتجاوز", async () => {
  await p.getByRole("button", { name: "سجل التغييرات" }).click();
  const dlg = p.getByRole("dialog");
  await dlg.getByText(/تجاوز: اختبار آلي/).waitFor();
  await dlg.getByText("تراجع", { exact: true }).first().waitFor();
  await shot(p, "18-change-log");
  await p.keyboard.press("Escape");
});

await step("مقارنة قبل/بعد مع الأصل", async () => {
  await p.goto(`${BASE}/versions/compare?a=${base.id}&b=${copyId}`);
  await p.getByText("تفاصيل الحصص المتغيرة").waitFor();
  await p.locator(".c.chg").first().waitFor();
  await shot(p, "19-compare");
});

await step("الاعتماد يغلق التعديل المباشر (التجاوز المسبب لا يمنع الاعتماد)", async () => {
  await p.goto(`${BASE}/versions`);
  await p.locator(`[data-version="E2E4 نسخة التعديل"]`).getByRole("button", { name: /^اعتماد/ }).click();
  await toast(p, /اعتُمد/);
  assert.equal((await one(db.from("schedule_versions").select("status").eq("id", copyId).single())).status, "approved");
  await p.goto(`${BASE}/versions/${copyId}/edit`);
  await p.getByText(/ولا يُعدَّل مباشرة/).waitFor();
});

const viewer = await loginAs("viewer@ajyal.local", "Viewer#2026");
await step("المشاهد يرى المعتمد فقط ولا يصل للإصدارات أو التعديل", async () => {
  const v = viewer.page;
  await v.goto(`${BASE}/timetables`);
  await v.locator("[data-sheet]").first().waitFor();
  const opts = await v.getByLabel("الإصدار").locator("option").allTextContents();
  assert.ok(opts.every((o) => o.includes("✓")), `خيارات: ${opts.join(" | ")}`);
  assert.equal(await v.getByRole("link", { name: "تعديل الجدول" }).count(), 0);
  await v.goto(`${BASE}/versions`); assert.equal(new URL(v.url()).pathname, "/");
  await v.goto(`${BASE}/versions/${copyId}/edit`); assert.equal(new URL(v.url()).pathname, "/");
});

// تنظيف: يبقى الإصدار الأصلي كما هو
await db.from("schedule_versions").delete().eq("id", copyId);
const after = await one(db.from("schedule_versions").select("status").eq("id", base.id).single());
await step("الإصدار الأصلي لم يتغير", async () => {
  const { count } = await db.from("schedule_entries").select("id", { count: "exact", head: true }).eq("version_id", base.id);
  assert.equal(count, entryCount);
  assert.equal(after.status, base.status);
});

await browser.close();
for (const r of results) console.log(r.join("  "));
const failed = results.filter((r) => r[0] === "✗").length;
console.log(`\n${results.length - failed}/${results.length} نجح`);
process.exit(failed ? 1 : 0);
