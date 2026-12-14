"use client";
import { useEffect, useMemo, useState } from "react";
import { Loader2, RotateCcw, Save, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, NativeSelect } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { useRunAction } from "@/components/crud/form-dialog";
import { cn } from "@/lib/utils";
import { saveRequirements } from "./actions";

type Row = { classroom_id: string; name: string; grade: number; weekly_periods: number; double_periods: number; teacher_id: string | null };
type Teacher = { id: string; name: string; target: number; max: number; assigned: number; shared: boolean };

export function RequirementsEditor({ subject, rows: initial, teachers, canEdit }: {
  subject: { id: string; name: string; default_weekly_periods: number; double_periods_per_week: number };
  rows: Row[]; teachers: Teacher[]; canEdit: boolean;
}) {
  const [rows, setRows] = useState(initial);
  useEffect(() => setRows(initial), [initial]);
  const { pending, run } = useRunAction();
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);

  // نصاب كل معلم بعد التعديلات غير المحفوظة
  const live = useMemo(() => {
    const m = new Map(teachers.map((t) => [t.id, t.assigned]));
    for (const r of initial) if (r.teacher_id) m.set(r.teacher_id, (m.get(r.teacher_id) ?? 0) - r.weekly_periods);
    for (const r of rows) if (r.teacher_id) m.set(r.teacher_id, (m.get(r.teacher_id) ?? 0) + r.weekly_periods);
    return m;
  }, [rows, initial, teachers]);

  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const grades = [...new Set(rows.map((r) => r.grade))];

  const fillGrade = (grade: number, teacher_id: string | null) =>
    setRows((rs) => rs.map((r) => (r.grade === grade ? { ...r, teacher_id } : r)));

  const save = () => run(() => saveRequirements(rows.map(({ classroom_id, weekly_periods, double_periods, teacher_id }) =>
    ({ classroom_id, subject_id: subject.id, weekly_periods, double_periods, teacher_id }))));

  const invalid = rows.some((r) => r.double_periods * 2 > r.weekly_periods);

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <THead><TR><TH>الفصل</TH><TH className="w-28 text-center">حصص/أسبوع</TH><TH className="w-28 text-center">متصلة</TH><TH>المعلم</TH></TR></THead>
          <TBody>
            {rows.map((r, i) => {
              const t = r.teacher_id ? teachers.find((x) => x.id === r.teacher_id) : null;
              return (
                <TR key={r.classroom_id} className={cn(!r.teacher_id && r.weekly_periods > 0 && "bg-destructive/5")}>
                  <TD className="font-medium">{r.name}</TD>
                  <TD><Input type="number" min={0} max={20} value={r.weekly_periods} disabled={!canEdit} aria-label={`حصص ${r.name}`}
                    onChange={(e) => set(i, { weekly_periods: Number(e.target.value) })} className="tabular h-8 text-center" /></TD>
                  <TD><Input type="number" min={0} max={10} value={r.double_periods} disabled={!canEdit} aria-label={`متصلة ${r.name}`}
                    onChange={(e) => set(i, { double_periods: Number(e.target.value) })}
                    className={cn("tabular h-8 text-center", r.double_periods * 2 > r.weekly_periods && "border-destructive")} /></TD>
                  <TD>
                    <NativeSelect value={r.teacher_id ?? ""} disabled={!canEdit} aria-label={`معلم ${r.name}`}
                      onChange={(e) => set(i, { teacher_id: e.target.value || null })} className="h-8">
                      <option value="">— غير مسند (يختار المحرك) —</option>
                      {teachers.map((x) => (
                        <option key={x.id} value={x.id}>{x.name} ({live.get(x.id)}/{x.target}){x.shared ? " · مشترك" : ""}</option>
                      ))}
                    </NativeSelect>
                    {t && (live.get(t.id) ?? 0) > t.max ? <p className="mt-1 text-xs text-destructive">يتجاوز الحد الأعلى لنصاب {t.name} ({t.max})</p> : null}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </div>
      {!teachers.length ? <p className="text-sm text-destructive">لا يوجد معلم مؤهل لهذه المادة في هذه المرحلة. أضف المادة إلى مؤهلات معلم من صفحة المعلمين.</p> : null}
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          {grades.map((g) => (
            <NativeSelect key={g} className="h-9 w-56" value="" aria-label={`إسناد الصف ${g}`}
              onChange={(e) => { if (e.target.value) fillGrade(g, e.target.value === "-" ? null : e.target.value); }}>
              <option value="">إسناد كل شعب الصف {g} إلى…</option>
              <option value="-">— فك الإسناد —</option>
              {teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </NativeSelect>
          ))}
          <Button variant="outline" size="sm" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, weekly_periods: subject.default_weekly_periods, double_periods: subject.double_periods_per_week })))}>
            <Wand2 /> القيم الافتراضية ({subject.default_weekly_periods})
          </Button>
          <div className="flex-1" />
          {dirty ? <Button variant="ghost" size="sm" onClick={() => setRows(initial)}><RotateCcw /> تراجع</Button> : null}
          <Button onClick={save} disabled={!dirty || pending || invalid}>{pending ? <Loader2 className="animate-spin" /> : <Save />} حفظ الخطة</Button>
        </div>
      ) : null}
    </div>
  );
}
