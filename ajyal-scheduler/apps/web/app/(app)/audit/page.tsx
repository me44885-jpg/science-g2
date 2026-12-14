import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const TABLES: Record<string, string> = {
  schools: "المدرسة", academic_years: "الأعوام", stages: "المراحل", periods: "الفترات", timing_profiles: "ملفات التوقيت",
  teachers: "المعلمون", subjects: "المواد", classrooms: "الفصول", class_subject_requirements: "الإسناد",
  teacher_subjects: "تأهيل المعلمين", teacher_stage_assignments: "مراحل المعلمين", rooms: "الغرف",
  duty_locations: "مواقع المناوبة", duty_periods: "أوقات المناوبة", duty_requirements: "احتياج المناوبة",
  schedule_runs: "تشغيل المحرك", schedule_versions: "الإصدارات", schedule_entries: "الحصص",
  duty_assignments: "المناوبات", excel_import: "استيراد Excel", export: "تصدير الجداول والتقارير", teacher_availability: "توفر المعلمين", teacher_preferences: "تفضيلات المعلمين", duty_sheets: "أوراق المناوبة", user_profiles: "المستخدمون", user_permissions: "الصلاحيات", scheduling_rules: "القواعد",
};
const ACTION = { INSERT: { l: "إضافة", v: "success" }, UPDATE: { l: "تعديل", v: "default" }, DELETE: { l: "حذف", v: "destructive" }, IMPORT: { l: "استيراد", v: "navy" }, EXPORT: { l: "تصدير", v: "muted" } } as const;

const FIELDS: Record<string, string> = {
  name: "الاسم", full_name: "الاسم", short_name: "الاسم المختصر", branding: "الهوية والترويسة", logo_path: "الشعار",
  role_code: "الدور", is_active: "الحالة", status: "الحالة", weekly_load_target: "النصاب المستهدف",
  weekly_load_max: "الحد الأعلى للنصاب", teacher_id: "المعلم", weekly_periods: "عدد الحصص", period_no: "رقم الحصة",
  weekday: "اليوم", start_time: "وقت البداية", end_time: "وقت النهاية", color: "اللون", is_current: "العام الحالي",
  approved_at: "الاعتماد", approved_by: "المعتمِد", transition_minutes: "دقائق الانتقال",
};

const IMPORT_LABELS: Record<string, string> = { subjects: "مواد", teachers: "معلمون", classrooms: "فصول", requirements: "أنصبة" };
function describe(row: { action?: string; old_data: unknown; new_data: unknown }) {
  if (row.action === "EXPORT") {
    const n = (row.new_data ?? {}) as { title?: string; format?: string; pages?: number };
    return `${n.title ?? ""} — ${n.format === "pdf" ? "PDF" : "Excel"} (${n.pages ?? 0} صفحة)`;
  }
  if (row.action === "IMPORT") {
    const st = (row.new_data ?? {}) as Record<string, { new: number; updated: number }>;
    return Object.entries(st).filter(([, v]) => v.new || v.updated)
      .map(([k, v]) => `${IMPORT_LABELS[k] ?? k}: ${v.new} جديد، ${v.updated} محدّث`).join(" · ");
  }
  const o = (row.old_data ?? {}) as Record<string, unknown>;
  const n = (row.new_data ?? {}) as Record<string, unknown>;
  const name = (n.full_name ?? n.name ?? o.full_name ?? o.name ?? "") as string;
  if (row.old_data && row.new_data) {
    const changed = Object.keys(n).filter((k) => !["updated_at"].includes(k) && JSON.stringify(n[k]) !== JSON.stringify(o[k]));
    return `${name}${name ? " — " : ""}${changed.map((k) => FIELDS[k] ?? k).join("، ")}`;
  }
  return name;
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ table?: string }> }) {
  await requirePermission((p) => p.role_code === "admin");
  const { table } = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("audit_logs").select("id, table_name, action, old_data, new_data, actor, created_at")
    .order("created_at", { ascending: false }).limit(200);
  if (table) q = q.eq("table_name", table);
  const [{ data: logs }, { data: users }] = await Promise.all([q, supabase.from("user_profiles").select("id, full_name")]);
  const names = new Map((users ?? []).map((u) => [u.id, u.full_name]));
  return (
    <>
      <PageHeader title="سجل العمليات" description="كل إضافة أو تعديل أو حذف على البيانات الحساسة، مع المستخدم والقيم قبل وبعد (آخر 200 عملية)" />
      <div className="flex flex-wrap gap-2">
        <Link href="/audit"><Badge variant={!table ? "navy" : "muted"}>الكل</Badge></Link>
        {Object.entries(TABLES).map(([k, v]) => (
          <Link key={k} href={`/audit?table=${k}`}><Badge variant={table === k ? "navy" : "muted"}>{v}</Badge></Link>
        ))}
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>الوقت</TH><TH>المستخدم</TH><TH>العملية</TH><TH>الجدول</TH><TH>التفاصيل</TH></TR></THead>
            <TBody>
              {(logs ?? []).map((l) => {
                const a = ACTION[l.action as keyof typeof ACTION] ?? { l: l.action, v: "muted" as const };
                return (
                  <TR key={l.id}>
                    <TD className="tabular whitespace-nowrap text-muted-foreground">
                      {new Date(l.created_at).toLocaleString("ar-SA-u-nu-latn-ca-gregory", { dateStyle: "short", timeStyle: "short" })}
                    </TD>
                    <TD>{l.actor ? names.get(l.actor) ?? "—" : "النظام"}</TD>
                    <TD><Badge variant={a.v}>{a.l}</Badge></TD>
                    <TD>{TABLES[l.table_name] ?? l.table_name}</TD>
                    <TD className="max-w-md truncate text-muted-foreground">{describe(l)}</TD>
                  </TR>
                );
              })}
              {!logs?.length ? <TR><TD colSpan={5} className="p-8 text-center text-muted-foreground">لا توجد عمليات مسجلة</TD></TR> : null}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
