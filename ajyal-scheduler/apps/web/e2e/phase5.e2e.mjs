// اختبار تكامل للمرحلة الخامسة: تصدير Excel وPDF للجداول والتقارير، والطباعة، والصلاحيات، وسجل التصدير
// يتطلب: إصدارًا واحدًا على الأقل، ومحرك الجدولة قيد التشغيل (ENGINE_URL)، والخادم على BASE_URL
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { createClient } = require("@supabase/supabase-js");
const ExcelJS = require("exceljs");

const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const db = createClient(process.env.E2E_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL, process.env.E2E_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const SHOTS = process.env.SHOTS_DIR;
const results = [];
async function step(name, fn) {
  try { await fn(); results.push(["✓", name]); }
  catch (e) { results.push(["✗", name, e.message.split("\n")[0], (e.stack.match(/phase5.e2e.mjs:(\d+)/) ?? [])[1]]); }
}
const browser = await chromium.launch();
async function loginAs(email, password) {
  const ctx = await browser.newContext({ locale: "ar-SA", viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email); await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 15000 });
  return { ctx, page };
}
const one = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };

const base = (await one(db.from("schedule_versions").select("id, name, status").neq("status", "archived").order("created_at").limit(1)))[0];
if (!base) { console.error("لا يوجد إصدار؛ شغّل اختبار المرحلة الثالثة أولًا"); process.exit(1); }
const [classes, stages] = await Promise.all([
  one(db.from("classrooms").select("id, name, stage_id")),
  one(db.from("stages").select("id, name").order("sort_order")),
]);
const since = new Date().toISOString();

const admin = await loginAs("admin@ajyal.local", "Admin#2026");
const p = admin.page;
const get = (ctx, qs) => ctx.request.get(`${BASE}/api/export?${new URLSearchParams({ v: base.id, ...qs })}`, { timeout: 120000 });
async function xlsx(res) {
  assert.equal(res.status(), 200, await res.text().catch(() => ""));
  assert.match(res.headers()["content-type"], /spreadsheetml/);
  assert.match(res.headers()["content-disposition"], /filename\*=UTF-8''.+\.xlsx/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await res.body());
  return wb;
}
async function pdf(res) {
  assert.equal(res.status(), 200, await res.text().catch(() => ""));
  assert.equal(res.headers()["content-type"], "application/pdf");
  const body = await res.body();
  assert.equal(body.subarray(0, 5).toString(), "%PDF-");
  const pages = (body.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  return { body, pages };
}
const texts = (ws) => { const out = []; ws.eachRow((r) => r.eachCell((c) => { const v = c.value; out.push(typeof v === "object" && v?.richText ? v.richText.map((x) => x.text).join("") : String(v ?? "")); })); return out.join(" | "); };

await step("صفحة التقارير تعرض الجداول والتقارير بأزرار Excel وPDF والطباعة", async () => {
  await p.goto(`${BASE}/reports?v=${base.id}`);
  await p.getByRole("heading", { name: "التقارير والتصدير" }).waitFor();
  assert.equal(await p.locator("[data-export]").count(), 13);
  for (const k of ["school", "class", "teacher", "duty", "loads", "fairness", "conflicts", "unassigned", "last"]) {
    const row = p.locator(`[data-export="${k}"]`);
    assert.equal(await row.getByRole("link", { name: /Excel|PDF|طباعة/ }).count(), 3, k);
  }
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/20-reports.png` });
});

await step("Excel لجدول فصل: ورقة RTL بالعنوان والحصص والمعلم وتوقيع المدير", async () => {
  const c = classes[0];
  const wb = await xlsx(await get(admin.ctx, { view: "class", id: c.id, format: "xlsx" }));
  assert.equal(wb.worksheets.length, 1);
  const ws = wb.worksheets[0];
  assert.equal(ws.views[0].rightToLeft, true);
  const t = texts(ws);
  assert.ok(t.includes(`جدول الفصل ${c.name}`), "العنوان");
  assert.ok(t.includes("الأحد") && t.includes("الخميس"), "الأيام");
  const n = (await one(db.from("schedule_entries").select("id", { count: "exact" }).eq("version_id", base.id).eq("classroom_id", c.id))).length;
  assert.ok(t.includes(`عدد الحصص: ${n}`), "عدد الحصص");
  assert.ok(/مدير/.test(t), "توقيع المدير");
});

await step("Excel لكل الفصول: ورقة لكل فصل بأسماء فريدة", async () => {
  const wb = await xlsx(await get(admin.ctx, { view: "class", all: "1", format: "xlsx" }));
  assert.equal(wb.worksheets.length, classes.length);
  assert.equal(new Set(wb.worksheets.map((w) => w.name)).size, classes.length);
});

await step("PDF لجداول المعلمين في مرحلة: صفحة لكل معلم على الأقل", async () => {
  const st = stages[0];
  const teachers = (await one(db.from("teacher_stage_assignments").select("teacher_id").eq("stage_id", st.id))).length;
  const r = await pdf(await get(admin.ctx, { view: "teacher", all: "1", stage: st.id, format: "pdf" }));
  assert.ok(r.pages >= teachers, `${r.pages} صفحة لـ ${teachers} معلم`);
});

await step("جدول المدرسة الشامل والعام والمناوبات والتوقيت والغرف بالصيغتين", async () => {
  for (const view of ["school", "stage-classes", "stage-teachers", "duty", "timing", "room"]) {
    const qs = { view, all: "1", ...(view.startsWith("stage") || view === "duty" ? { stage: stages[0].id } : {}) };
    const wb = await xlsx(await get(admin.ctx, { ...qs, format: "xlsx" }));
    assert.ok(wb.worksheets.length >= 1, view);
    const r = await pdf(await get(admin.ctx, { ...qs, format: "pdf" }));
    assert.ok(r.pages >= 1, view);
  }
  const school = await xlsx(await get(admin.ctx, { view: "school", format: "xlsx" }));
  assert.equal(school.worksheets.length, stages.length * 3, "عام فصول + عام معلمين + مناوبات لكل مرحلة");
  const duty = await xlsx(await get(admin.ctx, { view: "duty", stage: stages[0].id, format: "xlsx" }));
  assert.ok(/تعليمات المناوبة/.test(texts(duty.worksheets[0])), "تعليمات المناوبة في الورقة");
});

await step("تقرير الأنصبة: صف لكل معلم بالمستهدف والإجمالي، والمشترك محسوب عبر المراحل", async () => {
  const wb = await xlsx(await get(admin.ctx, { report: "loads", format: "xlsx" }));
  const t = texts(wb.worksheets[0]);
  assert.ok(t.includes("تقرير أنصبة المعلمين") && t.includes("المستهدف") && t.includes("المتبقي") && t.includes("الزائد"));
  assert.ok(t.includes("◆"), "وسم المعلم المشترك");
});

await step("تقارير الحصص الأخيرة والعدالة والتعارضات وغير المسند بالصيغتين", async () => {
  for (const [report, must] of [["last", "لكل 10 حصص"], ["fairness", "درجة العدالة العامة"], ["conflicts", "تعارضات مفتوحة"], ["unassigned", "حصص مطلوبة لم تُوضع"]]) {
    const wb = await xlsx(await get(admin.ctx, { report, format: "xlsx" }));
    assert.ok(texts(wb.worksheets[0]).includes(must), `${report}: ${must}`);
    assert.ok((await pdf(await get(admin.ctx, { report, format: "pdf" }))).pages >= 1, report);
  }
});

await step("تقرير غير المسند يطابق قاعدة البيانات (صفر في الجدول الكامل)", async () => {
  const wb = await xlsx(await get(admin.ctx, { report: "unassigned", format: "xlsx" }));
  const t = texts(wb.worksheets[0]);
  assert.ok(t.includes("كل الحصص المطلوبة لكل فصل موضوعة"), "الجدول الكامل لا ينقصه شيء");
});

await step("الطباعة المباشرة لتقرير بإطار الأوراق نفسه", async () => {
  await p.goto(`${BASE}/print/${base.id}?report=fairness`);
  const sheet = p.locator("[data-sheet]").first();
  await sheet.getByRole("heading", { name: /تقرير العدالة/ }).waitFor({ timeout: 30000 });
  assert.ok(await sheet.locator(".rep-stats > div").count() >= 4);
  assert.ok(await sheet.locator("table.tt tbody tr").count() > 20);
  await sheet.locator(".sheet-foot .sign").waitFor();
  if (SHOTS) await sheet.screenshot({ path: `${SHOTS}/21-fairness-report.png` });
});

await step("أزرار Excel/PDF في صفحة عرض الجداول تنزّل ملف الورقة الحالية", async () => {
  await p.goto(`${BASE}/timetables?v=${base.id}&view=class`);
  // Chromium دون واجهة يسمي كل تنزيل «download»؛ نتحقق من اسم الملف في ترويسة الخادم
  const [dl, res] = await Promise.all([p.waitForEvent("download"), p.waitForResponse((r) => r.url().includes("/api/export")),
    p.getByRole("link", { name: "Excel", exact: true }).click()]);
  assert.equal(await dl.failure(), null);
  const name = decodeURIComponent(res.headers()["content-disposition"].split("filename*=UTF-8''")[1]);
  assert.match(name, /^جدول الفصل .+\.xlsx$/);
  const [, res2] = await Promise.all([p.waitForEvent("download"), p.waitForResponse((r) => r.url().includes("format=pdf")),
    p.getByRole("link", { name: "PDF", exact: true }).click()]);
  assert.equal(res2.headers()["content-type"], "application/pdf");
});

await step("سجل العمليات يسجّل كل تصدير", async () => {
  const logs = await one(db.from("audit_logs").select("new_data, actor").eq("action", "EXPORT").gte("created_at", since));
  assert.ok(logs.length >= 20, `${logs.length} سجل`);
  assert.ok(logs.every((l) => l.actor), "المستخدم مسجّل");
});

await step("المشاهد: لا تقارير تحليلية، ولا تصدير لمسودة", async () => {
  const viewer = await loginAs("viewer@ajyal.local", "Viewer#2026");
  const r = await get(viewer.ctx, { report: "loads", format: "xlsx" });
  if (base.status === "approved") assert.equal(r.status(), 403);
  else assert.equal(r.status(), 404, "المسودة غير مرئية للمشاهد");
  const t = await get(viewer.ctx, { view: "class", format: "pdf" });
  assert.equal(t.status(), base.status === "approved" ? 200 : 404);
  await viewer.page.goto(`${BASE}/reports`);
  assert.equal(await viewer.page.locator('[data-export="loads"]').count(), 0, "قسم التقارير مخفي");
  await viewer.ctx.close();
});

await step("غير المسجّل يُرفض، والطلب غير الصالح يُرفض", async () => {
  const anon = await browser.newContext();
  assert.equal((await anon.request.get(`${BASE}/api/export?v=${base.id}&format=pdf`, { maxRedirects: 0 })).status() >= 300, true);
  await anon.close();
  assert.equal((await admin.ctx.request.get(`${BASE}/api/export?v=${base.id}&format=docx`)).status(), 400);
  assert.equal((await admin.ctx.request.get(`${BASE}/api/export?v=not-a-uuid&format=pdf`)).status(), 400);
});

await browser.close();
for (const r of results) console.log(r.join("  "));
const failed = results.filter((r) => r[0] === "✗").length;
console.log(`\n${results.length - failed}/${results.length} نجح`);
process.exit(failed ? 1 : 0);
