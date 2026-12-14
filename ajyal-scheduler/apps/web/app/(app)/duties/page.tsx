import { PageHeader } from "@/components/layout/page-header";
import { StageTabs } from "@/components/layout/stage-tabs";
import { StatCard } from "@/components/dashboard/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getProfile } from "@/lib/auth";
import { getStages, getTeachers } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { WEEKDAYS, fmtTime } from "@/lib/utils";
import { CalendarCheck, MapPin, ShieldCheck, Users } from "lucide-react";
import { DUTY_KINDS } from "@/lib/labels";
import { DutyLocationDialog, DutyPeriodDialog, DutyRequirementDialog, DutySheetDialog } from "./duties-client";

export default async function DutiesPage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const [profile, stages, teachers, sp] = await Promise.all([getProfile(), getStages(), getTeachers(), searchParams]);
  const stage = stages.find((s) => s.id === sp.stage) ?? stages[0];
  if (!stage) return <PageHeader title="المناوبات" description="أضف مرحلة أولًا" />;
  const sb = await createClient();
  const [{ data: periods }, { data: locations }, { data: sheet }] = await Promise.all([
    sb.from("duty_periods").select("*").eq("stage_id", stage.id).order("sort_order").order("start_time"),
    sb.from("duty_locations").select("*").eq("stage_id", stage.id).order("sort_order"),
    sb.from("duty_sheets").select("*").eq("stage_id", stage.id).limit(1).maybeSingle(),
  ]);
  const P = periods ?? [], L = locations ?? [];
  const { data: reqs } = await sb.from("duty_requirements").select("*").in("duty_location_id", L.map((l) => l.id).concat("00000000-0000-0000-0000-000000000000"));
  const Q = reqs ?? [];
  const canEdit = profile.can_write;

  const slotsPerWeek = Q.reduce((a, r) => a + r.teachers_needed * (r.frequency === "weekly" ? 1 : r.weekdays.length), 0);
  const stageTeachers = teachers.filter((t) => t.is_active && t.can_do_duty && t.teacher_stage_assignments.some((a) => a.stage_id === stage.id));
  const capacity = stageTeachers.reduce((a, t) => a + t.max_duties_per_week, 0);
  const tOpts = stageTeachers.map((t) => ({ value: t.id, label: t.full_name }));
  const locOpts = L.map((l) => ({ value: l.id, label: l.name, group: l.group_name }));
  const perOpts = P.map((p) => ({ value: p.id, label: `${p.name} (${fmtTime(p.start_time)})` }));
  const groups = [...new Set(L.map((l) => l.group_name))];

  return (
    <>
      <PageHeader title="المناوبات" description="فترات المناوبة ومواقعها وعدد المعلمين المطلوب؛ يوزّعها المحرك بعدالة دون تعارض مع الحصص" />
      <StageTabs stages={stages} current={stage.id} base="/duties" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="فترات المناوبة" value={P.length} icon={<CalendarCheck />} />
        <StatCard label="المواقع" value={L.length} icon={<MapPin />} tone="navy" />
        <StatCard label="مناوبات مطلوبة أسبوعيًا" value={slotsPerWeek} icon={<ShieldCheck />} tone="orange" />
        <StatCard label="الطاقة القصوى للمعلمين" value={capacity} hint={`${stageTeachers.length} معلمًا يشارك`} icon={<Users />}
          tone={capacity < slotsPerWeek ? "destructive" : "success"} />
      </div>
      {capacity < slotsPerWeek ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          المناوبات المطلوبة ({slotsPerWeek}) أكثر من الحد الأعلى لمناوبات المعلمين المشاركين ({capacity}). ارفع «الحد الأعلى للمناوبات» لبعض المعلمين أو قلل الاحتياج، وإلا سيتعذر إنشاء الجدول.
        </p>) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between"><CardTitle>فترات المناوبة</CardTitle>
            {canEdit ? <DutyPeriodDialog values={{ stage_id: stage.id, kind: "break", report_minutes_before: 0, sort_order: P.length + 1 }} /> : null}</CardHeader>
          <CardContent className="p-0"><Table>
            <THead><TR><TH>الفترة</TH><TH>النوع</TH><TH>الوقت</TH><TH /></TR></THead>
            <TBody>{P.map((p) => (
              <TR key={p.id}>
                <TD className="font-medium">{p.name}</TD>
                <TD>{DUTY_KINDS.find((k) => k.value === p.kind)?.label}</TD>
                <TD><span className="tabular" dir="ltr">{fmtTime(p.start_time)} – {fmtTime(p.end_time)}</span>{p.report_minutes_before ? <div className="text-xs text-muted-foreground">الحضور قبلها بـ {p.report_minutes_before} دقائق</div> : null}</TD>
                <TD><div className="flex justify-end">{canEdit ? <DutyPeriodDialog edit values={p} /> : null}</div></TD>
              </TR>))}
              {!P.length ? <TR><TD colSpan={4} className="p-6 text-center text-muted-foreground">لا توجد فترات</TD></TR> : null}
            </TBody></Table></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between"><CardTitle>المواقع</CardTitle>
            {canEdit ? <DutyLocationDialog values={{ stage_id: stage.id, sort_order: L.length + 1, group_name: groups[0] ?? "" }} /> : null}</CardHeader>
          <CardContent className="max-h-96 overflow-y-auto p-0"><Table>
            <TBody>{groups.flatMap((g) => [
              <TR key={g} className="bg-muted/50"><TD colSpan={2} className="py-1.5 text-xs font-semibold">{g}</TD></TR>,
              ...L.filter((l) => l.group_name === g).map((l) => (
                <TR key={l.id}><TD>{l.name}</TD><TD><div className="flex justify-end">{canEdit ? <DutyLocationDialog edit values={l} /> : null}</div></TD></TR>)),
            ])}
              {!L.length ? <TR><TD className="p-6 text-center text-muted-foreground">لا توجد مواقع</TD></TR> : null}
            </TBody></Table></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between"><CardTitle>احتياجات المناوبة (الموقع × الفترة)</CardTitle>
          {canEdit && L.length && P.length ? <DutyRequirementDialog locations={locOpts} periods={perOpts} teachers={tOpts}
            values={{ weekdays: ["0", "1", "2", "3", "4"], frequency: "daily", teachers_needed: 1, eligible_teacher_ids: [], excluded_teacher_ids: [] }} /> : null}</CardHeader>
        <CardContent className="p-0"><Table>
          <THead><TR><TH>الموقع</TH><TH>الفترة</TH><TH>الأيام</TH><TH className="text-center">المعلمون</TH><TH>شرط التفرغ</TH><TH>قيود</TH><TH /></TR></THead>
          <TBody>
            {Q.sort((a, b) => L.findIndex((l) => l.id === a.duty_location_id) - L.findIndex((l) => l.id === b.duty_location_id)).map((r) => {
              const l = L.find((x) => x.id === r.duty_location_id), p = P.find((x) => x.id === r.duty_period_id);
              const free = [r.require_free_period_before && `الحصة ${r.require_free_period_before}`, r.require_free_period_after && `الحصة ${r.require_free_period_after}`].filter(Boolean);
              return (
                <TR key={r.id}>
                  <TD><span className="text-xs text-muted-foreground">{l?.group_name} · </span>{l?.name}</TD>
                  <TD>{p?.name}</TD>
                  <TD className="text-xs">{r.weekdays.length === 5 ? "كل الأيام" : r.weekdays.map((d: number) => WEEKDAYS[d]).join("، ")}
                    {r.frequency === "weekly" ? <Badge variant="navy" className="ms-1">أسبوعية</Badge> : null}</TD>
                  <TD className="tabular text-center">{r.teachers_needed}</TD>
                  <TD className="text-xs">{free.length ? `متفرغ في ${free.join(" و")}` : "—"}</TD>
                  <TD className="text-xs">
                    {r.excluded_teacher_ids.length ? <Badge variant="muted">{r.excluded_teacher_ids.length} مستثنى</Badge> : null}
                    {r.eligible_teacher_ids.length ? <Badge variant="warning">مقصور على {r.eligible_teacher_ids.length}</Badge> : null}
                  </TD>
                  <TD><div className="flex justify-end">{canEdit ? <DutyRequirementDialog edit locations={locOpts} periods={perOpts} teachers={tOpts}
                    values={{ ...r, weekdays: r.weekdays.map(String) }} /> : null}</div></TD>
                </TR>);
            })}
            {!Q.length ? <TR><TD colSpan={7} className="p-6 text-center text-muted-foreground">لا توجد احتياجات</TD></TR> : null}
          </TBody></Table></CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between"><CardTitle>ورقة المناوبات المطبوعة</CardTitle>
          {canEdit ? <DutySheetDialog values={sheet ? { ...sheet, instructions: sheet.instructions.join("\n") }
            : { stage_id: stage.id, title: `جدول المناوبات — ${stage.name}` }} /> : null}</CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="font-semibold">{sheet?.title ?? "لم تُنشأ بعد"}</p>
          {sheet?.supervisors ? <p><span className="text-muted-foreground">المشرفون: </span>{sheet.supervisors}</p> : null}
          {sheet?.instructions.length ? <ol className="list-decimal space-y-1 pr-5">{sheet.instructions.map((i: string, k: number) => <li key={k}>{i}</li>)}</ol> : null}
        </CardContent>
      </Card>
    </>
  );
}
