import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarCheck, Clock, Cpu, Gauge, ShieldCheck, Users } from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { FairnessChart } from "@/components/schedule/fairness-chart";
import { IssueList, type Issue } from "@/components/schedule/issue-list";
import { TimetableGrid, type GridCell } from "@/components/schedule/timetable-grid";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { getClassrooms, getStages, getSubjects, getTeachers } from "@/lib/data";
import { RUN_STATUS } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { WEEKDAYS } from "@/lib/utils";

type TeacherMetric = {
  teacher_id: string; name: string; lessons: number; target: number; last: number; consecutive: number; gaps: number;
  duties: number; balance: number; heavy_days: number; switches: number; per_day: number[]; shared: boolean; score: number;
};
type Fairness = { overall: number; mean: number; stdev: number; teachers: TeacherMetric[]; totals: Record<string, number> };
type Stats = { seconds?: number; status?: string; variables?: number; constraints?: number; optimal?: boolean };

export default async function RunPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ class?: string; teacher?: string }>;
}) {
  await requirePermission((p) => p.role_code === "admin" || p.role_code === "scheduler");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const sb = await createClient();
  const { data: run } = await sb.from("schedule_runs")
    .select("id, status, created_at, started_at, finished_at, stage_ids, params, fairness_score, summary, solver_stats, error, version_id")
    .eq("id", id).maybeSingle();
  if (!run) notFound();
  const [{ data: issues }, { data: version }, stages, classrooms, subjects, teachers] = await Promise.all([
    sb.from("schedule_issues").select("severity, code, message, suggestion, details").eq("run_id", id).limit(500),
    run.version_id ? sb.from("schedule_versions").select("id, name, status, metrics").eq("id", run.version_id).maybeSingle() : Promise.resolve({ data: null }),
    getStages(), getClassrooms(), getSubjects(), getTeachers(),
  ]);
  const st = RUN_STATUS[run.status] ?? RUN_STATUS.failed;
  const stats = (run.solver_stats ?? {}) as Stats;
  const summary = (run.summary ?? {}) as { entries?: number; duties?: number; hard?: number; soft?: number };
  const fair = ((version?.metrics ?? {}) as { fairness?: Fairness }).fairness;
  const p = (run.params ?? {}) as { version_name?: string; time_limit?: number };
  const I = (issues ?? []) as Issue[];
  const running = run.status === "running" || run.status === "queued";

  // معاينة جدول فصل أو معلم
  const runClasses = classrooms.filter((c) => run.stage_ids.includes(c.stage_id));
  const runTeachers = teachers.filter((t) => t.teacher_stage_assignments.some((a) => run.stage_ids.includes(a.stage_id)));
  const cls = runClasses.find((c) => c.id === sp.class) ?? (sp.teacher ? undefined : runClasses[0]);
  const tch = runTeachers.find((t) => t.id === sp.teacher);
  type Grid = { title: string; cells: GridCell[]; slots: { weekday: number; period_no: number; start_time: string; end_time: string }[]; days: number[] };
  const grids: Grid[] = [];
  let dutyChips: { weekday: number; text: string }[] = [];
  if (version && (cls || tch)) {
    // المعلم المشترك: شبكة لكل مرحلة بأوقاتها الفعلية (أرقام الحصص تختلف زمنيًا بين المراحل)
    const stageIds = cls ? [cls.stage_id] : tch!.teacher_stage_assignments.map((a) => a.stage_id).filter((s) => run.stage_ids.includes(s));
    let q = sb.from("schedule_entries").select("weekday, period_no, classroom_id, subject_id, teacher_id, block_id").eq("version_id", version.id);
    q = cls ? q.eq("classroom_id", cls.id) : q.eq("teacher_id", tch!.id);
    const [{ data: entries }, { data: slots }, { data: duties }] = await Promise.all([
      q,
      sb.from("v_lesson_slots").select("stage_id, weekday, period_no, start_time, end_time").in("stage_id", stageIds).eq("is_default", true),
      tch ? sb.from("duty_assignments").select("weekday, duty_requirements(duty_locations(name), duty_periods(name))").eq("version_id", version.id).eq("teacher_id", tch.id) : Promise.resolve({ data: [] }),
    ]);
    const subj = new Map(subjects.map((s) => [s.id, s])), tn = new Map(teachers.map((t) => [t.id, t])), cn = new Map(classrooms.map((c) => [c.id, c]));
    for (const sid of stageIds) {
      const gslots = (slots ?? []).filter((s) => s.stage_id === sid && s.period_no != null).map((s) => ({ ...s, period_no: s.period_no! }));
      const cells: GridCell[] = (entries ?? []).filter((e) => cn.get(e.classroom_id)?.stage_id === sid).map((e) => {
        const s = subj.get(e.subject_id), t = tn.get(e.teacher_id ?? "");
        return { weekday: e.weekday, period_no: e.period_no, title: s?.name ?? "؟", color: s?.color, block: !!e.block_id,
          subtitle: cls ? (t?.short_name || t?.full_name) : cn.get(e.classroom_id)?.name };
      });
      grids.push({ title: stageIds.length > 1 ? stages.find((x) => x.id === sid)?.name ?? "" : "", cells, slots: gslots,
        days: [...new Set(gslots.map((s) => s.weekday))].sort() });
    }
    dutyChips = ((duties ?? []) as unknown as { weekday: number; duty_requirements: { duty_locations: { name: string }; duty_periods: { name: string } } }[])
      .sort((a, b) => a.weekday - b.weekday)
      .map((d) => ({ weekday: d.weekday, text: `${d.duty_requirements.duty_periods.name}: ${d.duty_requirements.duty_locations.name}` }));
  }

  return (
    <>
      <PageHeader title={p.version_name || "نتيجة إنشاء الجدول"}
        description={`بدأ ${new Date(run.created_at).toLocaleString("ar-SA-u-nu-latn-ca-gregory", { dateStyle: "medium", timeStyle: "short" })} · ${run.stage_ids.map((s: string) => stages.find((x) => x.id === s)?.name).join(" و")}`}
        actions={<Link href="/generate" className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowRight className="size-4" /> العودة لإنشاء الجدول</Link>} />

      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={st.variant} className="px-3 py-1 text-sm">{st.label}</Badge>
        {version ? <span className="text-sm text-muted-foreground">حُفظ كإصدار «{version.name}» (مسودة) — العرض والتعديل والاعتماد في المرحلة التالية</span> : null}
        {running ? <span className="text-sm text-muted-foreground">ما زال المحرك يعمل… حدّث الصفحة بعد قليل</span> : null}
      </div>
      {run.error ? <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{run.error}</p> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="درجة العدالة العامة" value={fair ? `${fair.overall}%` : "—"} hint={fair ? `المتوسط ${fair.mean} · التشتت ${fair.stdev}` : undefined} icon={<Gauge />} tone={fair && fair.overall >= 75 ? "success" : "orange"} />
        <StatCard label="الحصص الموزعة" value={summary.entries ?? 0} icon={<CalendarCheck />} />
        <StatCard label="المناوبات الموزعة" value={summary.duties ?? 0} icon={<ShieldCheck />} tone="navy" />
        <StatCard label="زمن الحل" value={stats.seconds != null ? `${Math.round(stats.seconds)} ث` : "—"}
          hint={stats.optimal ? "حل أمثل" : stats.variables ? `${stats.variables.toLocaleString("en")} متغيرًا · المهلة ${p.time_limit ?? "—"} ث` : undefined} icon={stats.optimal ? <Cpu /> : <Clock />} tone="yellow" />
      </div>

      {run.status === "infeasible" ? (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-destructive">تعذّر إنشاء الجدول — لم يُحفظ أي جدول ناقص</CardTitle>
            <p className="text-sm text-muted-foreground">عالج المشكلات الإلزامية أدناه من صفحات البيانات (
              <Link className="text-primary hover:underline" href="/teachers">المعلمون</Link>، <Link className="text-primary hover:underline" href="/loads">الأنصبة</Link>، <Link className="text-primary hover:underline" href="/duties">المناوبات</Link>، <Link className="text-primary hover:underline" href="/stages">أوقات الحصص</Link>
              ) ثم أعد المحاولة.</p>
          </CardHeader>
          <CardContent className="p-0"><IssueList issues={I.filter((i) => i.severity !== "info")} /></CardContent>
        </Card>
      ) : null}

      {fair ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader><CardTitle>توزيع درجات العدالة</CardTitle></CardHeader>
            <CardContent><FairnessChart scores={fair.teachers.map((t) => t.score)} />
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                {[["last", "حصص أخيرة"], ["consecutive", "تجاوز التتالي"], ["gaps", "فجوات"], ["duties", "مناوبات"], ["heavy_days", "أيام ضغط"], ["switches", "تنقل بين المراحل"]].map(([k, l]) => (
                  <div key={k} className="flex justify-between rounded bg-muted px-2 py-1"><dt>{l}</dt><dd className="font-semibold">{fair.totals[k] ?? 0}</dd></div>
                ))}
              </dl>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle className="flex items-center gap-2"><Users className="size-5" /> عدالة كل معلم (الأقل أولًا)</CardTitle></CardHeader>
            <CardContent className="max-h-[26rem] overflow-y-auto p-0">
              <Table>
                <THead><TR><TH>المعلم</TH><TH>الحصص</TH><TH>الأخيرة</TH><TH>تتالٍ</TH><TH>فجوات</TH><TH>مناوبات</TH><TH>الأيام</TH><TH>الدرجة</TH></TR></THead>
                <TBody>
                  {fair.teachers.map((t) => (
                    <TR key={t.teacher_id}>
                      <TD><Link className="hover:text-primary" href={`/generate/${id}?teacher=${t.teacher_id}`}>{t.name}</Link>{t.shared ? <Badge variant="navy" className="ms-1">مشترك</Badge> : null}</TD>
                      <TD>{t.lessons}</TD><TD>{t.last}</TD><TD>{t.consecutive}</TD><TD>{t.gaps}</TD><TD>{t.duties}</TD>
                      <TD className="whitespace-nowrap text-xs" dir="ltr">{t.per_day.join(" · ")}</TD>
                      <TD><Badge variant={t.score >= 80 ? "success" : t.score >= 60 ? "warning" : "destructive"}>{t.score}</Badge></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {grids.length ? (
        <Card>
          <CardHeader className="gap-3">
            <CardTitle>معاينة: {cls ? `جدول الفصل ${cls.name}` : `جدول ${tch!.full_name}`}</CardTitle>
            <form className="flex flex-wrap gap-2 text-sm" method="get">
              <select name="class" defaultValue={cls?.id ?? ""} className="h-9 rounded-lg border bg-card px-2" aria-label="الفصل">
                <option value="">— فصل —</option>
                {runClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select name="teacher" defaultValue={tch?.id ?? ""} className="h-9 rounded-lg border bg-card px-2" aria-label="المعلم">
                <option value="">— معلم —</option>
                {runTeachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
              <button className="h-9 rounded-lg border px-3 hover:bg-muted" type="submit">عرض</button>
            </form>
          </CardHeader>
          <CardContent className="space-y-4">
            {grids.map((g) => (
              <section key={g.title} className="space-y-2">
                {g.title ? <h3 className="font-semibold text-navy">{g.title}</h3> : null}
                <TimetableGrid slots={g.slots} cells={g.cells} days={g.days} />
              </section>
            ))}
            {dutyChips.length ? (
              <ul className="flex flex-wrap gap-2 text-xs" aria-label="المناوبات">{dutyChips.map((d, i) => <li key={i} className="rounded bg-brand-orange/10 px-2 py-1 text-brand-orange">مناوبة {WEEKDAYS[d.weekday]} — {d.text}</li>)}</ul>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {run.status !== "infeasible" && I.length ? (
        <Card>
          <CardHeader><CardTitle>ملاحظات المحرك</CardTitle></CardHeader>
          <CardContent className="p-0"><IssueList issues={I.filter((i) => i.severity !== "info")} /></CardContent>
        </Card>
      ) : null}
    </>
  );
}
