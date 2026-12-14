/** تسميات ثابتة تُستخدم في الخادم والمتصفح معًا (ليست بيانات؛ البيانات في قاعدة البيانات) */
export const DUTY_KINDS = [
  { value: "start_of_day", label: "بداية الدوام" },
  { value: "break", label: "الفسحة" },
  { value: "end_of_day", label: "نهاية الدوام" },
  { value: "other", label: "أخرى" },
];
export const PREF_KINDS = [
  { value: "avoid_day", label: "تجنّب يوم معيّن" },
  { value: "prefer_day_off", label: "يفضّل يومًا خاليًا من الحصص" },
  { value: "avoid_first_period", label: "تجنّب الحصة الأولى" },
  { value: "avoid_last_period", label: "تجنّب الحصة الأخيرة" },
  { value: "avoid_period", label: "تجنّب حصة برقم معيّن" },
  { value: "prefer_compact", label: "حصص متقاربة دون فراغات" },
];

export const RUN_STATUS: Record<string, { label: string; variant: "default" | "navy" | "success" | "warning" | "destructive" | "muted" }> = {
  queued: { label: "في الانتظار", variant: "muted" },
  running: { label: "قيد التنفيذ", variant: "navy" },
  complete: { label: "مكتمل", variant: "success" },
  complete_with_warnings: { label: "مكتمل مع تحذيرات", variant: "warning" },
  infeasible: { label: "غير قابل للحل", variant: "destructive" },
  failed: { label: "فشل", variant: "destructive" },
  cancelled: { label: "أُلغي", variant: "muted" },
};

export const VERSION_KINDS = [
  { value: "regular", label: "الجدول الأساسي" },
  { value: "revised", label: "جدول معدّل" },
  { value: "exams", label: "جدول الاختبارات" },
  { value: "temporary", label: "جدول بديل مؤقت" },
] as const;

export const SEVERITY = {
  hard: { label: "إلزامي", variant: "destructive" },
  soft: { label: "تفضيلي", variant: "warning" },
  info: { label: "معلومة", variant: "muted" },
} as const;

/** أنواع عرض الجداول (مشتركة بين الخادم والعميل) */
export const TIMETABLE_VIEWS = ["school", "stage-classes", "stage-teachers", "class", "teacher", "room", "duty", "timing"] as const;
