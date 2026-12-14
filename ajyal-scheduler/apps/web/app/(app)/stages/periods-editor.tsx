"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useRunAction } from "@/components/crud/form-dialog";
import { PERIOD_NAMES, cn, fmtTime } from "@/lib/utils";
import { savePeriods } from "./actions";

export type PeriodRow = { kind: string; label: string; start_time: string; end_time: string };

const KINDS = [
  { value: "lesson", label: "حصة دراسية" },
  { value: "break", label: "فسحة / نشاط" },
  { value: "prayer", label: "صلاة" },
  { value: "assembly", label: "طابور صباحي" },
  { value: "activity", label: "نشاط" },
  { value: "blocked", label: "فترة محجوبة" },
];

const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function PeriodsEditor({ profileId, initial, canEdit }: { profileId: string; initial: PeriodRow[]; canEdit: boolean }) {
  const norm = (r: PeriodRow[]) => r.map((x) => ({ ...x, start_time: x.start_time.slice(0, 5), end_time: x.end_time.slice(0, 5) }));
  const [rows, setRows] = useState<PeriodRow[]>(norm(initial));
  const { pending, run } = useRunAction();
  const dirty = JSON.stringify(rows) !== JSON.stringify(norm(initial));

  // تحقق فوري: تداخل وأوقات معكوسة
  const issues = useMemo(() => {
    const out = new Map<number, string>();
    rows.forEach((r, i) => {
      if (!r.start_time || !r.end_time || r.end_time <= r.start_time) out.set(i, "وقت النهاية قبل البداية");
      else if (i > 0 && rows[i - 1].end_time && r.start_time < rows[i - 1].end_time) out.set(i, "تتداخل مع الفترة السابقة");
    });
    return out;
  }, [rows]);

  let lessonNo = 0;
  const lessonMinutes = rows.filter((r) => r.kind === "lesson").reduce((a, r) => a + toMin(r.end_time) - toMin(r.start_time), 0);

  const update = (i: number, patch: Partial<PeriodRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => {
    const c = [...rs]; const j = i + d; if (j < 0 || j >= c.length) return rs; [c[i], c[j]] = [c[j], c[i]]; return c;
  });
  const add = () => setRows((rs) => {
    const last = rs.at(-1);
    const start = last ? last.end_time : "07:00";
    const n = rs.filter((r) => r.kind === "lesson").length + 1;
    return [...rs, { kind: "lesson", label: `الحصة ${PERIOD_NAMES[n] ?? n}`, start_time: start, end_time: toTime(toMin(start) + 45) }];
  });

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr><th className="w-14 px-2 py-2">#</th><th className="px-2 py-2 text-start">النوع</th><th className="px-2 py-2 text-start">الفترة</th>
              <th className="px-2 py-2">من</th><th className="px-2 py-2">إلى</th><th className="px-2 py-2">المدة</th>{canEdit ? <th className="w-28" /> : null}</tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r, i) => {
              const isLesson = r.kind === "lesson";
              if (isLesson) lessonNo++;
              const dur = r.start_time && r.end_time ? toMin(r.end_time) - toMin(r.start_time) : 0;
              return (
                <tr key={i} className={cn(!isLesson && "bg-muted/40", issues.has(i) && "bg-destructive/5")}>
                  <td className="px-2 py-1.5 text-center">{isLesson ? <Badge variant="navy" className="tabular">{lessonNo}</Badge> : null}</td>
                  <td className="px-2 py-1.5">
                    {canEdit ? (
                      <NativeSelect aria-label="نوع الفترة" className="h-9 min-w-32" value={r.kind} onChange={(e) => update(i, { kind: e.target.value })}>
                        {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                      </NativeSelect>
                    ) : KINDS.find((k) => k.value === r.kind)?.label}
                  </td>
                  <td className="px-2 py-1.5">
                    {canEdit ? <Input aria-label="اسم الفترة" className="h-9 min-w-40" value={r.label} onChange={(e) => update(i, { label: e.target.value })} /> : r.label}
                    {issues.has(i) ? <p className="mt-1 text-xs text-destructive">{issues.get(i)}</p> : null}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {canEdit ? <Input aria-label="من" type="time" dir="ltr" className="h-9 w-28 tabular" value={r.start_time} onChange={(e) => update(i, { start_time: e.target.value })} /> : <span className="tabular">{fmtTime(r.start_time)}</span>}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {canEdit ? <Input aria-label="إلى" type="time" dir="ltr" className="h-9 w-28 tabular" value={r.end_time} onChange={(e) => update(i, { end_time: e.target.value })} /> : <span className="tabular">{fmtTime(r.end_time)}</span>}
                  </td>
                  <td className="tabular px-2 py-1.5 text-center text-muted-foreground">{dur > 0 ? `${dur} د` : "—"}</td>
                  {canEdit ? (
                    <td className="px-2 py-1.5">
                      <div className="flex justify-end">
                        <Button variant="ghost" size="icon" aria-label="أعلى" onClick={() => move(i, -1)}><ArrowUp /></Button>
                        <Button variant="ghost" size="icon" aria-label="أسفل" onClick={() => move(i, 1)}><ArrowDown /></Button>
                        <Button variant="ghost" size="icon" aria-label="حذف الفترة" className="text-destructive" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}><Trash2 /></Button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              );
            })}
            {!rows.length ? <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">لا توجد فترات بعد</td></tr> : null}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {lessonNo} حصص يوميًا · {lessonMinutes} دقيقة تدريس
          {rows.length ? <> · الدوام {fmtTime(rows[0].start_time)} – {fmtTime(rows.at(-1)!.end_time)}</> : null}
        </p>
        {canEdit ? (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={add}><Plus /> فترة</Button>
            {dirty ? <Button variant="ghost" size="sm" onClick={() => setRows(norm(initial))}><Undo2 /> تراجع</Button> : null}
            <Button size="sm" disabled={!dirty || pending || issues.size > 0}
              onClick={() => run(() => savePeriods(profileId, rows))}>
              {pending ? <Loader2 className="animate-spin" /> : <Save />} حفظ الأوقات
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
