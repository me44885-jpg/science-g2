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
