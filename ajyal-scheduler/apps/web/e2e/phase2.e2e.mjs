// اختبار تكامل للمرحلة الثانية: إدخال البيانات واستيراد Excel
// التشغيل: BASE_URL=http://127.0.0.1:3000 node e2e/phase2.e2e.mjs
// ينشئ بيانات بالبادئة E2E ويحذفها في النهاية.
import { createRequire } from "node:module";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ExcelJS = require("exceljs");
const { createClient } = require("@supabase/supabase-js");

const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const db = createClient(process.env.E2E_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL, process.env.E2E_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const SHOTS = process.env.SHOTS_DIR;
const TMP = mkdtempSync(join(tmpdir(), "ajyal-e2e-"));
const results = [];
async function step(name, fn) {
  try { await fn(); results.push(["✓", name]); }
  catch (e) {
    results.push(["✗", name, e.message.split("\n")[0], (e.stack.match(/phase2.e2e.mjs:(\d+)/) ?? [])[1]]);
    if (process.env.FAIL_DIR && globalThis.__page) await globalThis.__page.screenshot({ path: `${process.env.FAIL_DIR}/fail-${results.length}.png` }).catch(() => {});
  }
}
const browser = await chromium.launch();
async function loginAs(email, password) {
  const ctx = await browser.newContext({ locale: "ar-SA", viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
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

const { data: stages } = await db.from("stages").select("id, name, code").order("sort_order");
const lower = stages.find((s) => s.code === "primary_lower"), upper = stages.find((s) => s.code === "primary_upper");

// تنظيف أي بقايا تشغيل سابق
async function cleanup() {
  await db.from("class_subject_requirements").delete().like("teacher_id", "%").in("classroom_id",
    (await db.from("classrooms").select("id").like("code", "E2E%")).data?.map((c) => c.id) ?? []);
  await db.from("classrooms").delete().like("code", "E2E%");
  await db.from("teachers").delete().like("employee_code", "E2E%");
  await db.from("subjects").delete().like("code", "E2E%");
  await db.from("duty_locations").delete().like("name", "E2E%");
}
await cleanup();

const admin = await loginAs("admin@ajyal.local", "Admin#2026");
const p = admin.page;
globalThis.__page = p;

await step("أوقات الحصص: رفض فترتين متداخلتين قبل الحفظ", async () => {
  await p.goto(`${BASE}/stages`);
  const start = p.getByLabel("من", { exact: true }).nth(1); // بداية الفترة الثانية
  await start.waitFor();
  const orig = await start.inputValue();
  await start.fill("07:10");
  await p.getByText("تتداخل مع الفترة السابقة").first().waitFor();
  assert.ok(await p.getByRole("button", { name: /حفظ الأوقات/ }).first().isDisabled(), "زر الحفظ معطل عند التداخل");
  await start.fill(orig);
});

await step("إضافة مادة جديدة مع التحقق من الحصص المتصلة", async () => {
  await p.goto(`${BASE}/subjects?stage=${upper.id}`);
  await p.getByRole("button", { name: "مادة جديدة" }).click();
  await p.fill("#f-code", "E2E1"); await p.fill("#f-name", "مادة اختبار");
  await p.fill("#f-default_weekly_periods", "2"); await p.fill("#f-double_periods_per_week", "2");
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "المتصلة");
  await p.fill("#f-double_periods_per_week", "1");
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "تم حفظ المادة");
  const s = await one(db.from("subjects").select("*").eq("code", "E2E1").single());
  assert.equal(s.double_periods_per_week, 1);
});

await step("المعلم المشترك يُسجَّل مرة واحدة ويرتبط بمرحلتين", async () => {
  await p.goto(`${BASE}/teachers`);
  await p.getByRole("button", { name: "معلم جديد" }).click();
  const dlg = p.getByRole("dialog");
  await p.fill("#f-full_name", "معلم اختبار مشترك"); await p.fill("#f-employee_code", "E2E-T1");
  await dlg.getByLabel(lower.name).first().check(); await dlg.getByLabel(upper.name).first().check();
  await dlg.getByLabel("مادة اختبار").check();
  await dlg.getByLabel("English").first().check();
  await p.fill("#f-weekly_load_target", "30"); await p.fill("#f-weekly_load_max", "24");
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "النصاب المستهدف أكبر");
  await p.fill("#f-weekly_load_target", "20");
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "تم حفظ بيانات المعلم");
  const t = await one(db.from("teachers").select("id, teacher_stage_assignments(stage_id), teacher_subjects(subject_id)").eq("employee_code", "E2E-T1"));
  assert.equal(t.length, 1, "سجل واحد فقط");
  assert.equal(t[0].teacher_stage_assignments.length, 2, "مرتبط بمرحلتين");
  assert.ok(t[0].teacher_subjects.length >= 2);
  await p.getByPlaceholder(/بحث/).fill("E2E-T1");
  await p.getByText("مشترك", { exact: true }).first().waitFor();
});

await step("رقم تعريفي مكرر يُرفض برسالة عربية", async () => {
  await p.getByRole("button", { name: "معلم جديد" }).click();
  const dlg = p.getByRole("dialog");
  await p.fill("#f-full_name", "مكرر"); await p.fill("#f-employee_code", "E2E-T1");
  await dlg.getByLabel(lower.name).first().check();
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "مكررة");
  await p.keyboard.press("Escape");
});

await step("التوافر والتفضيلات للمعلم", async () => {
  const t = await one(db.from("teachers").select("id").eq("employee_code", "E2E-T1").single());
  await p.goto(`${BASE}/teachers/${t.id}`);
  await p.getByRole("button", { name: "فترة", exact: true }).click();
  await p.fill("#f-start_time", "07:15"); await p.fill("#f-end_time", "08:45"); await p.fill("#f-reason", "E2E");
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "أُضيفت فترة");
  await p.getByRole("button", { name: "تفضيل", exact: true }).click();
  await p.selectOption("#f-kind", "avoid_last_period");
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "أُضيف التفضيل");
  await p.getByText("تجنّب الحصة الأخيرة").waitFor();
  assert.equal((await one(db.from("teacher_availability").select("id").eq("teacher_id", t.id))).length, 1);
});

await step("إنشاء شعب صف دفعة واحدة وتطبيق خطة المواد عليها", async () => {
  await p.goto(`${BASE}/classrooms?stage=${upper.id}`);
  await p.getByRole("button", { name: "إنشاء شعب صف" }).click();
  await p.fill("#f-grade", "9"); await p.fill("#f-grade_name", "E2E"); await p.fill("#f-sections", "س ص");
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "أُنشئت 2 فصول");
  // رموز الصفوف الجديدة 9A/9B → نعيد تسميتها ببادئة E2E لتسهيل التنظيف
  for (const [c, n] of [["9A", "E2EA"], ["9B", "E2EB"]]) await db.from("classrooms").update({ code: n }).eq("stage_id", upper.id).eq("code", c);
  const cls = await one(db.from("classrooms").select("id, class_subject_requirements(subject_id)").like("code", "E2E%"));
  assert.equal(cls.length, 2);
  assert.ok(cls[0].class_subject_requirements.length > 5, "طُبقت خطة المواد الافتراضية");
  const { data: off } = await db.from("v_classroom_load").select("name, required_periods").eq("stage_id", upper.id).not("name", "like", "E2E%").neq("required_periods", 35);
  assert.equal(off.length, 0, "لم تتغير خطط الفصول الموجودة");
});

await step("الإسناد: معلم غير مؤهل غير متاح، والمؤهل يُحفظ ويُحدّث النصاب", async () => {
  const subj = await one(db.from("subjects").select("id").eq("code", "E2E1").single());
  await p.goto(`${BASE}/loads?stage=${upper.id}&subject=${subj.id}`);
  const sel = p.getByLabel("معلم E2E/س");
  const opts = await sel.locator("option").allTextContents();
  assert.ok(opts.some((o) => o.includes("معلم اختبار مشترك")), "المؤهل يظهر");
  assert.equal(opts.length, 2, "لا يظهر إلا المعلم المؤهل");
  await sel.selectOption({ label: opts.find((o) => o.includes("معلم اختبار")) });
  await p.getByLabel("حصص E2E/س").fill("2");
  await p.getByRole("button", { name: "حفظ الخطة" }).click();
  await toast(p, "حُفظت خطة");
  const t = await one(db.from("teachers").select("id").eq("employee_code", "E2E-T1").single());
  const r = await one(db.from("class_subject_requirements").select("weekly_periods").eq("teacher_id", t.id));
  assert.equal(r.length, 1); assert.equal(r[0].weekly_periods, 2);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/05-loads.png` });
});

await step("قاعدة البيانات ترفض إسناد معلم غير مؤهل حتى لو تجاوز الواجهة", async () => {
  const t = await one(db.from("teachers").select("id").eq("employee_code", "E2E-T1").single());
  const c = await one(db.from("classrooms").select("id").eq("code", "E2EA").single());
  const arabic = await one(db.from("subjects").select("id").eq("stage_id", upper.id).eq("code", "ARB").single());
  const { error } = await db.from("class_subject_requirements").update({ teacher_id: t.id }).eq("classroom_id", c.id).eq("subject_id", arabic.id);
  assert.match(error?.message ?? "", /غير مؤهل/);
});

await step("المناوبات: إضافة موقع واحتياج بشرط التفرغ", async () => {
  await p.goto(`${BASE}/duties?stage=${upper.id}`);
  await p.getByRole("button", { name: "موقع", exact: true }).click();
  await p.fill("#f-group_name", "E2E منطقة"); await p.fill("#f-name", "E2E بوابة");
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "تم حفظ الموقع");
  await p.getByRole("button", { name: "احتياج", exact: true }).click();
  await p.selectOption("#f-duty_location_id", { label: "E2E بوابة" });
  await p.fill("#f-teachers_needed", "2"); await p.fill("#f-require_free_period_before", "3"); await p.fill("#f-require_free_period_after", "4");
  await p.getByRole("button", { name: "حفظ" }).click();
  await toast(p, "تم حفظ احتياج");
  const loc = await one(db.from("duty_locations").select("id, duty_requirements(*)").eq("name", "E2E بوابة").single());
  assert.equal(loc.duty_requirements[0].teachers_needed, 2);
  assert.equal(loc.duty_requirements[0].require_free_period_before, 3);
});

// ---------------- Excel ----------------
async function download(path) {
  const r = await p.request.get(`${BASE}${path}`);
  assert.equal(r.status(), 200);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await r.body()); return wb;
}
async function upload(wb, name) {
  const f = join(TMP, name); await wb.xlsx.writeFile(f);
  await p.goto(`${BASE}/import`);
  await p.getByTestId("excel-input").setInputFiles(f);
  await toast(p, "تمت قراءة الملف");
}

await step("تصدير البيانات الحالية ثم إعادة استيرادها دون أخطاء (رحلة كاملة)", async () => {
  const wb = await download("/api/excel");
  assert.deepEqual(wb.worksheets.map((w) => w.name), ["المواد", "المعلمون", "الفصول", "الأنصبة", "تعليمات"]);
  assert.ok(wb.getWorksheet("المعلمون").views[0].rightToLeft, "الورقة من اليمين لليسار");
  assert.ok(wb.getWorksheet("المعلمون").rowCount >= 59);
  await upload(wb, "roundtrip.xlsx");
  await p.getByText(/^0 خطأ$/).waitFor();
  await p.getByText(/^0 جديد$/).waitFor();
});

await step("الاستيراد يكتشف المكرر والمراجع المفقودة ويسمح بالتصحيح ثم الحفظ", async () => {
  const wb = await download("/api/excel?empty=1");
  const t = wb.getWorksheet("المعلمون");
  t.addRow(["E2E-X1", "معلم مستورد", "", "علوم", `${lower.name}، ${upper.name}`, "SCI", 18, 20, 6, 0, "نعم", 3, ""]);
  t.addRow(["E2E-X1", "مكرر في الملف", "", "", lower.name, "", 18, 20, 6, 0, "نعم", 3, ""]);
  t.addRow(["E2E-X2", "مرحلة خاطئة", "", "", "مرحلة غير موجودة", "", 18, 20, 6, 0, "ربما", 3, ""]);
  const c = wb.getWorksheet("الفصول");
  c.addRow([upper.name, "E2EC", "E2E/ع", 9, "ع", 20, "E2E-X1", ""]);
  const r = wb.getWorksheet("الأنصبة");
  r.addRow([upper.name, "E2EC", "SCI", 3, 0, "E2E-X1"]);
  r.addRow([upper.name, "E2EC", "ARB", 8, 0, "E2E-X1"]);   // غير مؤهل
  r.addRow([upper.name, "NOPE", "SCI", 3, 0, ""]);         // فصل غير موجود
  await upload(wb, "errors.xlsx");
  await p.getByText(/^4 خطأ$/).waitFor();
  assert.ok(await p.getByRole("button", { name: /اعتماد الاستيراد/ }).isDisabled(), "لا يُسمح بالحفظ مع وجود أخطاء");
  await p.getByText("مكرر في الملف").first().waitFor();
  await p.getByText(/المرحلة «مرحلة غير موجودة» غير موجودة/).waitFor();
  // تصحيح من المعاينة: تصحيح المرحلة والقيمة المنطقية
  await p.getByLabel("المراحل سطر 4").fill(lower.name);
  await p.getByLabel("يشارك في المناوبة سطر 4").fill("لا");
  await p.getByRole("button", { name: /إعادة التحقق/ }).click();
  await p.getByText(/^3 خطأ$/).waitFor(); // يبقى: المكرر، وغير المؤهل، والفصل غير الموجود
  await p.getByRole("button", { name: /^الأنصبة/ }).click();
  await p.getByText(/غير مؤهل لمادة ARB/).waitFor();
  await p.getByRole("button", { name: /^المعلمون/ }).click();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/06-import-preview.png` });
  await p.getByText(/تخطَّ الصفوف/).click();
  await p.getByRole("button", { name: /اعتماد الاستيراد/ }).click();
  await p.getByText("اكتمل الاستيراد").waitFor();
  const imp = await one(db.from("teachers").select("id, can_do_duty, teacher_stage_assignments(stage_id)").in("employee_code", ["E2E-X1", "E2E-X2"]).order("employee_code"));
  assert.equal(imp.length, 2, "استُورد المعلمان السليمان فقط");
  assert.equal(imp[0].teacher_stage_assignments.length, 2, "المشترك مرتبط بمرحلتين");
  assert.equal(imp[1].can_do_duty, false, "التصحيح من المعاينة حُفظ");
  const cls = await one(db.from("classrooms").select("id, homeroom_teacher_id, class_subject_requirements(weekly_periods, teacher_id)").eq("code", "E2EC").single());
  assert.equal(cls.homeroom_teacher_id, imp[0].id);
  assert.equal(cls.class_subject_requirements.length, 1, "حُفظ الإسناد السليم وتُخطي غير المؤهل");
  const { data: log } = await db.from("audit_logs").select("action").eq("table_name", "excel_import").limit(1);
  assert.equal(log?.[0]?.action, "IMPORT", "عملية الاستيراد مسجلة");
});

await step("الاستيراد لا يحذف بيانات حالية", async () => {
  const before = (await one(db.from("teachers").select("id"))).length;
  const wb = await download("/api/excel?empty=1");
  wb.getWorksheet("المعلمون").addRow(["E2E-T1", "", "", "تخصص محدث"]);
  await upload(wb, "update.xlsx");
  await p.getByText(/^1 تحديث$/).waitFor();
  await p.getByRole("button", { name: /اعتماد الاستيراد/ }).click();
  await p.getByText("اكتمل الاستيراد").waitFor();
  const t = await one(db.from("teachers").select("full_name, specialization, teacher_stage_assignments(stage_id)").eq("employee_code", "E2E-T1").single());
  assert.equal(t.full_name, "معلم اختبار مشترك", "الخلية الفارغة أبقت الاسم");
  assert.equal(t.specialization, "تخصص محدث");
  assert.equal(t.teacher_stage_assignments.length, 2, "لم يُزل ربط المراحل");
  assert.equal((await one(db.from("teachers").select("id"))).length, before);
});

const viewer = await loginAs("viewer@ajyal.local", "Viewer#2026");
await step("المشاهد لا يرى أزرار التعديل ولا يستطيع الاستيراد أو التصدير", async () => {
  const v = viewer.page;
  await v.goto(`${BASE}/teachers`);
  await v.getByText("المعلمون").first().waitFor();
  assert.equal(await v.getByRole("button", { name: "معلم جديد" }).count(), 0);
  assert.equal(await v.getByRole("link", { name: /استيراد/ }).count(), 0);
  await v.goto(`${BASE}/import`); assert.equal(new URL(v.url()).pathname, "/");
  assert.equal((await v.request.get(`${BASE}/api/excel`)).status(), 403);
});

await step("البيانات التجريبية سليمة بعد الاختبار (كل فصل 35 حصة)", async () => {
  await cleanup();
  const { data: off } = await db.from("v_classroom_load").select("name").neq("required_periods", 35);
  assert.equal(off.length, 0, off.map((o) => o.name).join("، "));
});
await db.from("teachers").delete().like("employee_code", "E2E%");
await browser.close();
for (const r of results) console.log(r.join("  "));
const failed = results.filter((r) => r[0] === "✗").length;
console.log(`\n${results.length - failed}/${results.length} نجح`);
process.exit(failed ? 1 : 0);
