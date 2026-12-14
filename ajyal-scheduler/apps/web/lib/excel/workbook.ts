import "server-only";
import ExcelJS from "exceljs";
import { SHEETS, normHeader, type RawSheets, type SheetKey } from "./spec";

const NAVY = "FF0F1A4A";

/** إنشاء ملف Excel منسق (RTL) من صفوف بيانات */
export async function buildWorkbook(data: Partial<Record<SheetKey, Record<string, unknown>[]>>, schoolName: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "جدول أجيال المواهب";
  wb.created = new Date();
  for (const spec of SHEETS) {
    const ws = wb.addWorksheet(spec.title, { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
    ws.columns = spec.cols.map((c) => ({ header: c.required ? `${c.header} *` : c.header, key: c.key, width: c.width ?? 14 }));
    const head = ws.getRow(1);
    head.height = 32;
    head.eachCell((cell, i) => {
      const col = spec.cols[i - 1];
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, name: "Arial" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: col?.required ? "FF00876D" : NAVY } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      if (col?.note) cell.note = col.note;
    });
    for (const r of data[spec.key] ?? []) ws.addRow(r);
    ws.eachRow((row, n) => {
      if (n === 1) return;
      row.eachCell({ includeEmpty: true }, (c) => {
        c.alignment = { horizontal: "right", vertical: "middle" };
        c.border = { bottom: { style: "hair", color: { argb: "FFD0D5E2" } } };
      });
    });
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: spec.cols.length } };
    ws.headerFooter.oddFooter = `&R${schoolName}&L&P / &N`;
  }
  // ورقة تعليمات
  const help = wb.addWorksheet("تعليمات", { views: [{ rightToLeft: true }] });
  help.getColumn(1).width = 110;
  [
    "تعليمات الاستيراد — جدول أجيال المواهب",
    "• الأعمدة الخضراء (المعلَّمة بنجمة) إلزامية.",
    "• يُطابَق كل سجل بمفتاحه: المعلم بالرقم التعريفي، والمادة والفصل بالرمز داخل المرحلة.",
    "• السجل الموجود يُحدَّث، والجديد يُضاف، ولا يُحذف أي سجل حالي أبدًا.",
    "• الخلية الفارغة عند التحديث تعني: أبقِ القيمة الحالية كما هي.",
    "• المراحل ورموز المواد في ورقة المعلمين تُفصل بفاصلة (,) أو (،). الربط يُضاف ولا يُزال.",
    "• القيم المنطقية: نعم / لا.",
    "• يعرض التطبيق معاينة كاملة بالأخطاء والتحذيرات قبل الحفظ، ويمكن تصحيح الخلايا من المعاينة.",
  ].forEach((t, i) => { const c = help.getCell(i + 1, 1); c.value = t; c.font = { bold: i === 0, size: i === 0 ? 14 : 11, name: "Arial" }; c.alignment = { horizontal: "right" }; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return v.result === undefined ? "" : String(v.result);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

/** قراءة ملف Excel: تتعرف على الأوراق بعناوينها أو باسمها، وتعيد خلايا نصية */
export async function readWorkbook(buf: ArrayBuffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const sheets: RawSheets = {};
  const missingHeaders: Partial<Record<SheetKey, string[]>> = {};
  const unknownSheets: string[] = [];
  wb.eachSheet((ws) => {
    const headers: string[] = [];
    ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { headers[i] = normHeader(cellText(c.value)); });
    // اختيار الورقة الأكثر تطابقًا
    let best: (typeof SHEETS)[number] | undefined, score = 0;
    for (const spec of SHEETS) {
      const s = spec.cols.filter((c) => headers.includes(normHeader(c.header))).length + (normHeader(ws.name) === normHeader(spec.title) ? 2 : 0);
      if (s > score) { score = s; best = spec; }
    }
    if (!best || score < 2 || sheets[best.key]) { if (normHeader(ws.name) !== normHeader("تعليمات")) unknownSheets.push(ws.name); return; }
    const colIdx = new Map(best.cols.map((c) => [c.key, headers.indexOf(normHeader(c.header))]));
    missingHeaders[best.key] = best.cols.filter((c) => c.required && colIdx.get(c.key)! < 0).map((c) => c.header);
    const rows: { row: number; values: Record<string, string> }[] = [];
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const values: Record<string, string> = {};
      for (const c of best!.cols) { const i = colIdx.get(c.key)!; values[c.key] = i > 0 ? cellText(row.getCell(i).value) : ""; }
      if (Object.values(values).some(Boolean)) rows.push({ row: n, values });
    });
    sheets[best.key] = rows;
  });
  return { sheets, missingHeaders, unknownSheets };
}
