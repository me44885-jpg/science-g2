/** تعريف أوراق ملف Excel وأعمدتها — مشترك بين التصدير والاستيراد والمعاينة */
export type SheetKey = "subjects" | "teachers" | "classrooms" | "requirements";
export type ColKind = "text" | "int" | "bool" | "color" | "list";
export type Col = { key: string; header: string; kind: ColKind; required?: boolean; newOnly?: boolean; width?: number; note?: string };
// required: إلزامي دائمًا (مفتاح أو مرجع) · newOnly: إلزامي عند الإضافة فقط؛ الفارغ عند التحديث يبقي القيمة الحالية
export type SheetSpec = { key: SheetKey; title: string; cols: Col[] };

export const SHEETS: SheetSpec[] = [
  { key: "subjects", title: "المواد", cols: [
    { key: "stage", header: "المرحلة", kind: "text", required: true, width: 22, note: "اسم المرحلة كما في التطبيق" },
    { key: "code", header: "رمز المادة", kind: "text", required: true, width: 12 },
    { key: "name", header: "اسم المادة", kind: "text", newOnly: true, width: 22 },
    { key: "specialization", header: "التخصص", kind: "text", width: 18 },
    { key: "default_weekly_periods", header: "الحصص الأسبوعية", kind: "int", width: 10 },
    { key: "double_periods_per_week", header: "الحصص المتصلة", kind: "int", width: 10 },
    { key: "max_per_day", header: "الحد اليومي", kind: "int", width: 10 },
    { key: "allow_last_period", header: "تسمح بالحصة الأخيرة", kind: "bool", width: 12 },
    { key: "required_room_type", header: "نوع الغرفة", kind: "text", width: 18 },
    { key: "display_tag", header: "وسم الطباعة", kind: "text", width: 20 },
    { key: "color", header: "اللون", kind: "color", width: 10 },
  ] },
  { key: "teachers", title: "المعلمون", cols: [
    { key: "employee_code", header: "الرقم التعريفي", kind: "text", required: true, width: 14 },
    { key: "full_name", header: "الاسم الكامل", kind: "text", newOnly: true, width: 26 },
    { key: "short_name", header: "الاسم المختصر", kind: "text", width: 14 },
    { key: "specialization", header: "التخصص", kind: "text", width: 18 },
    { key: "stages", header: "المراحل", kind: "list", width: 28, note: "أكثر من مرحلة تُفصل بفاصلة" },
    { key: "subjects", header: "رموز المواد", kind: "list", width: 24, note: "رموز المواد المؤهل لها مفصولة بفاصلة" },
    { key: "weekly_load_target", header: "النصاب المستهدف", kind: "int", width: 10 },
    { key: "weekly_load_max", header: "الحد الأعلى للنصاب", kind: "int", width: 10 },
    { key: "daily_max", header: "الحد اليومي الأعلى", kind: "int", width: 10 },
    { key: "daily_min", header: "الحد اليومي الأدنى", kind: "int", width: 10 },
    { key: "can_do_duty", header: "يشارك في المناوبة", kind: "bool", width: 10 },
    { key: "max_duties_per_week", header: "الحد الأعلى للمناوبات", kind: "int", width: 10 },
    { key: "notes", header: "ملاحظات", kind: "text", width: 24 },
  ] },
  { key: "classrooms", title: "الفصول", cols: [
    { key: "stage", header: "المرحلة", kind: "text", required: true, width: 22 },
    { key: "code", header: "رمز الفصل", kind: "text", required: true, width: 10 },
    { key: "name", header: "اسم الفصل", kind: "text", newOnly: true, width: 14 },
    { key: "grade", header: "الصف", kind: "int", newOnly: true, width: 8 },
    { key: "section", header: "الشعبة", kind: "text", newOnly: true, width: 8 },
    { key: "student_count", header: "عدد الطلاب", kind: "int", width: 10 },
    { key: "homeroom_code", header: "معلم الفصل (الرقم التعريفي)", kind: "text", width: 16 },
    { key: "print_notes", header: "ملاحظات الطباعة", kind: "text", width: 30 },
  ] },
  { key: "requirements", title: "الأنصبة", cols: [
    { key: "stage", header: "المرحلة", kind: "text", required: true, width: 22 },
    { key: "classroom_code", header: "رمز الفصل", kind: "text", required: true, width: 10 },
    { key: "subject_code", header: "رمز المادة", kind: "text", required: true, width: 12 },
    { key: "weekly_periods", header: "الحصص الأسبوعية", kind: "int", required: true, width: 10 },
    { key: "double_periods", header: "المتصلة", kind: "int", width: 10 },
    { key: "teacher_code", header: "المعلم (الرقم التعريفي)", kind: "text", width: 16 },
  ] },
];

export type RawRow = { row: number; values: Record<string, string> };
export type RawSheets = Partial<Record<SheetKey, RawRow[]>>;
export type RowStatus = "new" | "update" | "error";
export type PreviewRow = RawRow & { status: RowStatus; errors: string[]; warnings: string[]; cellErrors: string[] };
export type Preview = { sheets: Partial<Record<SheetKey, PreviewRow[]>>; missingHeaders: Partial<Record<SheetKey, string[]>>; ok: boolean };

/** مطابقة العناوين بمرونة (مسافات، تشكيل، ألف/همزة) */
export function normHeader(h: string) {
  return h.replace(/[ً-ْـ*]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
}
export const TRUE_WORDS = ["نعم", "1", "true", "yes", "صح", "✓"];
export const FALSE_WORDS = ["لا", "0", "false", "no", "خطأ"];
