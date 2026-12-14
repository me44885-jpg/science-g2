"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Search, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, NativeSelect } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { DeleteButton, FormDialog, type Field, type Option } from "@/components/crud/form-dialog";
import { WEEKDAYS } from "@/lib/utils";
import { deleteTeacher, saveTeacher } from "./actions";

export type TeacherRow = Record<string, unknown> & {
  id: string; full_name: string; employee_code: string; specialization: string | null;
  weekly_load_target: number; weekly_load_max: number; is_active: boolean; can_do_duty: boolean; allow_overload: boolean;
  stage_ids: string[]; subject_ids: string[]; assigned: number;
};

export function teacherFields(stages: Option[], subjects: Option[]): Field[] {
  return [
    { type: "hidden", name: "id" },
    { type: "text", name: "full_name", label: "الاسم الكامل", required: true },
    { type: "text", name: "employee_code", label: "الرقم التعريفي", required: true, dir: "ltr" },
    { type: "text", name: "short_name", label: "الاسم المختصر للطباعة", hint: "يظهر داخل خانات الجدول" },
    { type: "text", name: "specialization", label: "التخصص" },
    { type: "checks", name: "stage_ids", label: "المراحل التي يعمل بها", options: stages, span: 2,
      hint: "المعلم المشترك يُسجَّل مرة واحدة ويُربط بأكثر من مرحلة" },
    { type: "checks", name: "subject_ids", label: "المواد المؤهل لتدريسها", options: subjects, span: 2, columns: 3,
      hint: "تُحفظ فقط مواد المراحل المختارة أعلاه" },
    { type: "number", name: "weekly_load_target", label: "النصاب الأسبوعي المستهدف", min: 0, max: 60, required: true },
    { type: "number", name: "weekly_load_max", label: "الحد الأعلى للنصاب", min: 0, max: 60, required: true },
    { type: "number", name: "daily_max", label: "الحد الأعلى للحصص اليومية", min: 0, max: 12, required: true },
    { type: "number", name: "daily_min", label: "الحد الأدنى للحصص اليومية", min: 0, max: 12, required: true },
    { type: "checks", name: "workdays", label: "أيام العمل", options: WEEKDAYS.slice(0, 5).map((d, i) => ({ value: String(i), label: d })), span: 2, columns: 5 },
    { type: "switch", name: "can_do_duty", label: "يشارك في المناوبات" },
    { type: "number", name: "max_duties_per_week", label: "الحد الأعلى للمناوبات أسبوعيًا", min: 0, max: 20, required: true },
    { type: "select", name: "duty_stage_override_id", label: "مرحلة المناوبة", options: stages, empty: "تلقائي (المرحلة ذات النصاب الأعلى)", span: 2 },
    { type: "switch", name: "allow_overload", label: "موافقة إدارية بتجاوز النصاب" },
    { type: "switch", name: "is_active", label: "نشط" },
    { type: "textarea", name: "notes", label: "ملاحظات إدارية", rows: 2 },
  ];
}

const DEFAULTS = { weekly_load_target: 24, weekly_load_max: 24, daily_max: 7, daily_min: 0, workdays: ["0", "1", "2", "3", "4"],
  can_do_duty: true, max_duties_per_week: 3, is_active: true, stage_ids: [], subject_ids: [] };

export function TeachersTable({ rows, stages, subjects, canEdit }: {
  rows: TeacherRow[]; stages: (Option & { color: string })[]; subjects: Option[]; canEdit: boolean;
}) {
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [filter, setFilter] = useState("");
  const fields = useMemo(() => teacherFields(stages, subjects), [stages, subjects]);
  const shown = rows.filter((t) =>
    (!q || t.full_name.includes(q) || t.employee_code.toLowerCase().includes(q.toLowerCase()) || (t.specialization ?? "").includes(q))
    && (!stage || t.stage_ids.includes(stage))
    && (filter !== "shared" || t.stage_ids.length > 1)
    && (filter !== "under" || t.assigned < t.weekly_load_target)
    && (filter !== "over" || t.assigned > t.weekly_load_max));
  const subjName = new Map(subjects.map((s) => [s.value, s.label.split(" — ")[0]]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم أو الرقم أو التخصص" className="pr-9" />
        </div>
        <NativeSelect value={stage} onChange={(e) => setStage(e.target.value)} className="w-48" aria-label="المرحلة">
          <option value="">كل المراحل</option>
          {stages.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </NativeSelect>
        <NativeSelect value={filter} onChange={(e) => setFilter(e.target.value)} className="w-48" aria-label="تصفية">
          <option value="">الكل</option>
          <option value="shared">المشتركون بين المراحل</option>
          <option value="under">نصاب ناقص</option>
          <option value="over">نصاب زائد</option>
        </NativeSelect>
        {canEdit ? <FormDialog title="إضافة معلم" fields={fields} values={DEFAULTS} action={saveTeacher} wide
          trigger={<Button><Plus /> معلم جديد</Button>} /> : null}
      </div>
      <p className="text-sm text-muted-foreground">{shown.length} من {rows.length} معلمًا</p>
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <THead><TR><TH>المعلم</TH><TH>التخصص</TH><TH>المراحل</TH><TH>المواد</TH><TH className="text-center">المسند / المستهدف</TH><TH>الحالة</TH><TH /></TR></THead>
          <TBody>
            {shown.map((t) => {
              const diff = t.assigned - t.weekly_load_target;
              return (
                <TR key={t.id} className={t.is_active ? "" : "opacity-60"}>
                  <TD>
                    <Link href={`/teachers/${t.id}`} className="font-medium hover:text-primary hover:underline">{t.full_name}</Link>
                    <div className="tabular text-xs text-muted-foreground" dir="ltr">{t.employee_code}</div>
                  </TD>
                  <TD>{t.specialization ?? "—"}</TD>
                  <TD>
                    <div className="flex flex-wrap gap-1">
                      {t.stage_ids.map((id) => { const s = stages.find((x) => x.value === id); return s ? (
                        <span key={id} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs">
                          <span className="size-2 rounded-full" style={{ background: s.color }} />{s.label}</span>) : null; })}
                      {t.stage_ids.length > 1 ? <Badge variant="warning">مشترك</Badge> : null}
                    </div>
                  </TD>
                  <TD className="max-w-60 truncate text-xs text-muted-foreground">
                    {[...new Set(t.subject_ids.map((s) => subjName.get(s)))].join("، ") || "—"}
                  </TD>
                  <TD className="tabular text-center">
                    <Badge variant={t.assigned > t.weekly_load_max ? "destructive" : diff === 0 ? "success" : diff < 0 ? "warning" : "navy"}>
                      {t.assigned} / {t.weekly_load_target}
                    </Badge>
                  </TD>
                  <TD className="space-x-1 space-x-reverse whitespace-nowrap">
                    {!t.is_active ? <Badge variant="muted">غير نشط</Badge> : null}
                    {!t.can_do_duty ? <Badge variant="muted">بلا مناوبة</Badge> : null}
                    {t.allow_overload ? <Badge variant="warning">تجاوز معتمد</Badge> : null}
                  </TD>
                  <TD>
                    <div className="flex justify-end">
                      <Button asChild variant="ghost" size="icon" title="التوافر والتفضيلات"><Link href={`/teachers/${t.id}`}><CalendarClock /></Link></Button>
                      {canEdit ? <>
                        <FormDialog mode="edit" title={`تعديل ${t.full_name}`} fields={fields} values={t} action={saveTeacher} wide />
                        <DeleteButton action={() => deleteTeacher(t.id)} confirmText={`حذف المعلم «${t.full_name}»؟ ستُفك إسناداته.`} />
                      </> : null}
                    </div>
                  </TD>
                </TR>
              );
            })}
            {!shown.length ? <TR><TD colSpan={7} className="p-8 text-center text-muted-foreground">لا توجد نتائج</TD></TR> : null}
          </TBody>
        </Table>
      </div>
    </div>
  );
}
