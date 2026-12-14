import Link from "next/link";
import {
  AlertTriangle, BookOpen, CalendarDays, CheckCircle2, Clock, Layers, Scale, School, ShieldCheck,
  Sparkles, Users, FileSpreadsheet, Activity, CircleSlash,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { LoadChart, type LoadBucket } from "@/components/dashboard/load-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getCurrentYear, getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { arNum } from "@/lib/utils";

type Stats = {
  teachers: number; shared_teachers: number; classrooms: number; subjects: number; stages: number;
  weekly_periods: number; unassigned_periods: number; duty_slots_per_week: number;
  last_run: { id: string; status: string; created_at: string; fairness_score: number | null } | null;
  current_version_id: string | null; conflicts: number; unmet_soft_constraints: number; setup_completion: number;
};

const RUN_STATUS: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "muted" | "default" }> = {
  complete: { label: "مكتمل", variant: "success" },
  complete_with_warnings: { label: "مكتمل مع تحذيرات", variant: "warning" },
  infeasible: { label: "غير قابل للحل", variant: "destructive" },
  failed: { label: "فشل", variant: "destructive" },
  running: { label: "قيد التنفيذ", variant: "default" },
  queued: { label: "في الانتظار", variant: "muted" },
  cancelled: { label: "أُلغي", variant: "muted" },
};

const SHORTCUTS = [
  { href: "/teachers", label: "إدارة المعلمين", icon: Users },
  { href: "/stages", label: "المراحل وأوقات الحصص", icon: Clock },
  { href: "/subjects", label: "المواد والأنصبة", icon: BookOpen },
  { href: "/classrooms", label: "الفصول", icon: School },
  { href: "/duties", label: "إعداد المناوبات", icon: ShieldCheck },
  { href: "/generate", label: "إنشاء الجدول الذكي", icon: Sparkles, staff: true },
  { href: "/timetables", label: "عرض الجداول", icon: CalendarDays },
  { href: "/reports", label: "التقارير والتصدير", icon: FileSpreadsheet },
];

export default async function DashboardPage() {
  const [profile, year] = await Promise.all([getProfile(), getCurrentYear()]);
  const supabase = await createClient();

  if (!year) {
    return (
      <>
        <PageHeader title="لوحة التحكم" />
        <Card className="p-8 text-center text-muted-foreground">لا يوجد عام دراسي حالي. أنشئ عامًا دراسيًا من الإعدادات.</Card>
      </>
    );
  }

  const [{ data: statsRaw }, { data: loads }, { data: stages }] = await Promise.all([
    supabase.rpc("dashboard_stats", { p_year: year.id }),
    supabase.from("v_teacher_loads").select("assigned_periods, weekly_load_target, stage_count"),
    supabase.from("stages").select("id, name, color, classrooms(count), teacher_stage_assignments(count)")
      .eq("academic_year_id", year.id).order("sort_order"),
  ]);
  const s = statsRaw as unknown as Stats;

  // توزيع الأنصبة على شرائح
  const buckets: LoadBucket[] = ["0–9", "10–14", "15–19", "20–22", "23–24", "25+"].map((range) => ({ range, count: 0 }));
  for (const l of loads ?? []) {
    const v = l.assigned_periods ?? 0;
    const i = v < 10 ? 0 : v < 15 ? 1 : v < 20 ? 2 : v < 23 ? 3 : v <= 24 ? 4 : 5;
    buckets[i].count++;
  }
  const overTarget = (loads ?? []).filter((l) => (l.assigned_periods ?? 0) > (l.weekly_load_target ?? 0)).length;
  const run = s.last_run ? RUN_STATUS[s.last_run.status] ?? RUN_STATUS.queued : null;

  const checklist = [
    { ok: s.stages > 0, label: "المراحل الدراسية وأيام الدوام", href: "/stages" },
    { ok: s.classrooms > 0, label: "الفصول الدراسية", href: "/classrooms" },
    { ok: s.subjects > 0, label: "المواد وعدد حصصها", href: "/subjects" },
    { ok: s.teachers > 0, label: "المعلمون وتخصصاتهم", href: "/teachers" },
    { ok: s.weekly_periods > 0 && s.unassigned_periods === 0, label: "إسناد جميع الحصص لمعلمين", href: "/loads",
      note: s.unassigned_periods > 0 ? `${arNum(s.unassigned_periods)} حصة غير مسندة` : undefined },
    { ok: s.duty_slots_per_week > 0, label: "مواقع المناوبة وأوقاتها", href: "/duties" },
  ];

  return (
    <>
      <PageHeader
        title={`أهلًا ${profile.full_name}`}
        description="نظرة عامة على بيانات الجدولة وحالة الجدول الحالي"
        actions={profile.role_code !== "viewer" ? (
          <Button asChild><Link href="/generate"><Sparkles /> إنشاء الجدول الذكي</Link></Button>
        ) : null}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="المعلمون" value={arNum(s.teachers)} hint={`${arNum(s.shared_teachers)} مشتركون بين المراحل`} icon={<Users />} href="/teachers" />
        <StatCard label="الفصول" value={arNum(s.classrooms)} hint={`في ${arNum(s.stages)} مراحل`} icon={<School />} tone="navy" href="/classrooms" />
        <StatCard label="المواد" value={arNum(s.subjects)} icon={<BookOpen />} tone="orange" href="/subjects" />
        <StatCard label="المراحل" value={arNum(s.stages)} icon={<Layers />} tone="yellow" href="/stages" />
        <StatCard label="الحصص الأسبوعية المطلوبة" value={arNum(s.weekly_periods)}
          hint={s.unassigned_periods ? `${arNum(s.unassigned_periods)} غير مسندة` : "جميعها مسندة"} icon={<CalendarDays />} tone="primary" href="/loads" />
        <StatCard label="المناوبات الأسبوعية" value={arNum(s.duty_slots_per_week)} hint="خانة مناوبة في الأسبوع" icon={<ShieldCheck />} tone="navy" href="/duties" />
        <StatCard label="التعارضات" value={arNum(s.conflicts)} hint={s.current_version_id ? "في الإصدار الحالي" : "لا يوجد جدول بعد"}
          icon={s.conflicts ? <AlertTriangle /> : <CheckCircle2 />} tone={s.conflicts ? "destructive" : "success"} />
        <StatCard label="قيود تفضيلية غير محققة" value={arNum(s.unmet_soft_constraints)} icon={<CircleSlash />} tone="orange" />
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>اكتمال إعداد البيانات</CardTitle>
            <CardDescription>يجب اكتمال البيانات قبل إنشاء الجدول النهائي</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <Progress value={s.setup_completion} tone={s.setup_completion === 100 ? "success" : "primary"} />
              <span className="tabular text-sm font-semibold">{arNum(s.setup_completion)}%</span>
            </div>
            <ul className="space-y-2">
              {checklist.map((c) => (
                <li key={c.label}>
                  <Link href={c.href} className="flex items-center gap-2 rounded-lg p-1.5 text-sm hover:bg-muted">
                    {c.ok ? <CheckCircle2 className="size-4 text-success" /> : <AlertTriangle className="size-4 text-warning" />}
                    <span className="flex-1">{c.label}</span>
                    {c.note ? <span className="text-xs text-destructive">{c.note}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>آخر عملية إنشاء جدول</CardTitle>
            <CardDescription>حالة محرك الجدولة</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {s.last_run && run ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2"><Activity className="size-4 text-muted-foreground" /><Badge variant={run.variant}>{run.label}</Badge></div>
                <p className="text-sm text-muted-foreground">
                  {new Date(s.last_run.created_at).toLocaleString("ar-SA-u-nu-latn-ca-gregory", { dateStyle: "medium", timeStyle: "short" })}
                </p>
                {s.last_run.fairness_score != null ? <p className="text-sm">درجة العدالة: <b className="tabular">{Math.round(s.last_run.fairness_score)}</b> / 100</p> : null}
              </div>
            ) : (
              <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">لم يُنشأ أي جدول بعد. بعد اكتمال البيانات، انتقل إلى «إنشاء الجدول الذكي».</p>
            )}
            <div className="space-y-2">
              {(stages ?? []).map((st) => (
                <div key={st.id} className="flex items-center gap-2 text-sm">
                  <span className="size-2.5 rounded-full" style={{ background: st.color }} />
                  <span className="flex-1">{st.name}</span>
                  <span className="tabular text-muted-foreground">
                    {arNum((st.classrooms as unknown as { count: number }[])[0]?.count ?? 0)} فصل ·{" "}
                    {arNum((st.teacher_stage_assignments as unknown as { count: number }[])[0]?.count ?? 0)} معلم
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Scale className="size-4" /> توزيع أنصبة المعلمين</CardTitle>
            <CardDescription>{overTarget ? `${arNum(overTarget)} معلم فوق النصاب المستهدف` : "جميع الأنصبة ضمن المستهدف"}</CardDescription>
          </CardHeader>
          <CardContent><LoadChart data={buckets} /></CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-navy">اختصارات</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {SHORTCUTS.filter((x) => !("staff" in x) || profile.role_code !== "viewer").map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href}
              className="group flex items-center gap-3 rounded-xl border bg-card p-4 text-sm font-medium shadow-sm transition hover:border-primary hover:shadow-md">
              <span className="grid size-9 place-items-center rounded-lg bg-muted text-navy transition group-hover:bg-primary group-hover:text-white"><Icon className="size-4" /></span>
              {label}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
