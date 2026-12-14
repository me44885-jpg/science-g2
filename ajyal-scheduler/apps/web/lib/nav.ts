export type NavItem = { href: string; label: string; icon: string; phase: number; group: string; roles?: string[] };

/** phase: مرحلة التنفيذ التي تكتمل فيها الصفحة (للإشارة في القائمة إلى ما لم يكتمل بعد) */
export const NAV: NavItem[] = [
  { href: "/", label: "لوحة التحكم", icon: "LayoutDashboard", phase: 1, group: "الرئيسية" },
  { href: "/stages", label: "المراحل وأوقات الحصص", icon: "Clock", phase: 2, group: "البيانات" },
  { href: "/teachers", label: "المعلمون", icon: "Users", phase: 2, group: "البيانات" },
  { href: "/subjects", label: "المواد", icon: "BookOpen", phase: 2, group: "البيانات" },
  { href: "/classrooms", label: "الفصول", icon: "School", phase: 2, group: "البيانات" },
  { href: "/loads", label: "الأنصبة والإسناد", icon: "Scale", phase: 2, group: "البيانات" },
  { href: "/rooms", label: "الغرف والمرافق", icon: "DoorOpen", phase: 2, group: "البيانات" },
  { href: "/duties", label: "المناوبات", icon: "ShieldCheck", phase: 2, group: "البيانات" },
  { href: "/import", label: "استيراد وتصدير Excel", icon: "FileUp", phase: 2, group: "البيانات", roles: ["admin", "scheduler"] },
  { href: "/generate", label: "إنشاء الجدول الذكي", icon: "Sparkles", phase: 3, group: "الجدولة", roles: ["admin", "scheduler"] },
  { href: "/timetables", label: "عرض الجداول", icon: "CalendarDays", phase: 4, group: "الجدولة" },
  { href: "/versions", label: "الإصدارات", icon: "GitBranch", phase: 4, group: "الجدولة", roles: ["admin", "scheduler"] },
  { href: "/reports", label: "التقارير والتصدير", icon: "FileSpreadsheet", phase: 5, group: "الجدولة" },
  { href: "/settings", label: "الإعدادات", icon: "Settings", phase: 1, group: "النظام", roles: ["admin"] },
  { href: "/settings/years", label: "الأعوام الدراسية", icon: "CalendarRange", phase: 6, group: "النظام", roles: ["admin"] },
  { href: "/settings/users", label: "المستخدمون والصلاحيات", icon: "UserCog", phase: 1, group: "النظام", roles: ["admin"] },
  { href: "/audit", label: "سجل العمليات", icon: "History", phase: 1, group: "النظام", roles: ["admin"] },
];

export const CURRENT_PHASE = 6;
