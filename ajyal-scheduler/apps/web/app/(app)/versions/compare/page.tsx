import Link from "next/link";
import { ArrowRight, GitCompare } from "lucide-react";
import { WeekGrid, index } from "@/components/sheets/sheets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody as TableBody, TD as TableCell, TH as TableHead, THead as TableHeader, TR as TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadTimetable, type TEntry, type TimetableData } from "@/lib/timetable";
import { WEEKDAYS } from "@/lib/utils";
import { ClassPicker } from "./class-picker";

export const metadata = { title: "مقارنة الإصدارات" };

type Diff = { classroom_id: string; weekday: number; period_no: number; a?: TEntry; b?: TEntry };

/** الفرق على مستوى الخانة: لكل فصل ويوم وحصة، المادة والمعلم والغرفة قبل وبعد */
function diffEntries(A: TimetableData, B: TimetableData): Diff[] {
  const key = (e: TEntry) => `${e.classroom_id}|${e.weekday}|${e.period_no}`;
  const ma = new Map(A.entries.map((e) => [key(e), e])), mb = new Map(B.entries.map((e) => [key(e), e]));
  const out: Diff[] = [];
  for (const k of new Set([...ma.keys(), ...mb.keys()])) {
    const a = ma.get(k), b = mb.get(k);
    if (a && b && a.subject_id === b.subject_id && a.teacher_id === b.teacher_id && a.room_id === b.room_id) continue;
    const [c, w, p] = k.split("|");
    out.push({ classroom_id: c, weekday: Number(w), period_no: Number(p), a, b });
  }
  return out;
}
function diffDuties(A: TimetableData, B: TimetableData) {
  const g = (d: TimetableData) => {
    const m = new Map<string, string[]>();
    for (const x of d.duties) { const k = `${x.duty_requirement_id}|${x.weekday}`; m.set(k, [...(m.get(k) ?? []), x.teacher_id].sort()); }
    return m;
  };
  const a = g(A), b = g(B);
  return [...new Set([...a.keys(), ...b.keys()])].filter((k) => (a.get(k) ?? []).join() !== (b.get(k) ?? []).join())
    .map((k) => ({ req: k.split("|")[0], weekday: Number(k.split("|")[1]), a: a.get(k) ?? [], b: b.get(k) ?? [] }));
}

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string; cls?: string }> }) {
  await requirePermission((p) => p.role_code !== "viewer");
  const sp = await searchParams;
  const [A, B] = await Promise.all([sp.a ? loadTimetable(sp.a) : null, sp.b ? loadTimetable(sp.b) : null]);
  if (!A || !B) return <p className="text-sm text-muted-foreground">اختر إصدارين للمقارنة من <Link className="text-primary" href="/versions">صفحة الإصدارات</Link>.</p>;
  const sb = await createClient();
  const [ca, cb] = await Promise.all([sb.rpc("version_conflicts", { p_version: A.version.id }), sb.rpc("version_conflicts", { p_version: B.version.id })]);
  const ixA = index(A), ixB = index(B);
  const diffs = diffEntries(A, B).sort((x, y) => (ixB.cls.get(x.classroom_id)?.name ?? "").localeCompare(ixB.cls.get(y.classroom_id)?.name ?? "", "ar") || x.weekday - y.weekday || x.period_no - y.period_no);
  const duties = diffDuties(A, B);
  const changedClasses = [...new Set(diffs.map((d) => d.classroom_id))];
  const cls = sp.cls && B.classes.some((c) => c.id === sp.cls) ? sp.cls : changedClasses[0];
  const touchedTeachers = new Set(diffs.flatMap((d) => [d.a?.teacher_id, d.b?.teacher_id]).filter(Boolean));
  const desc = (ix: typeof ixA, e?: TEntry) => e ? `${ix.sub.get(e.subject_id)?.name ?? ""} — ${e.teacher_id ? ix.tch.get(e.teacher_id)?.short : "بلا معلم"}${e.room_id ? ` (${ix.room.get(e.room_id)?.name})` : ""}` : "—";
  const changedSlots = new Set(diffs.filter((d) => d.classroom_id === cls).map((d) => `${d.weekday}-${d.period_no}`));
  const st = cls ? B.stages.find((s) => s.id === B.classes.find((c) => c.id === cls)?.stage_id) : undefined;
  const grid = (D: TimetableData, ix: typeof ixA, mark: string) => st && cls ? (
    <WeekGrid st={st} entries={D.entries.filter((e) => e.classroom_id === cls)} render={(e) => {
      const s = ix.sub.get(e.subject_id);
      return <div className={`c${changedSlots.has(`${e.weekday}-${e.period_no}`) ? ` chg ${mark}` : ""}`} style={{ ["--c" as string]: s?.color ?? undefined }}>
        <b>{s?.name}</b><span>{e.teacher_id ? ix.tch.get(e.teacher_id)?.short : ""}</span></div>;
    }} />
  ) : null;

  const stat = (label: string, a: number | string, b: number | string) => (
    <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-bold text-navy tabular">{a} <span className="text-muted-foreground">←</span> {b}</p></div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-navy"><GitCompare className="text-primary" /> مقارنة الإصدارات</h1>
          <p className="mt-1 text-sm text-muted-foreground"><b>{A.version.name}</b> (قبل) ← <b>{B.version.name}</b> (بعد)</p>
        </div>
        <Button variant="outline" asChild><Link href="/versions"><ArrowRight /> الإصدارات</Link></Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stat("خانات تغيّرت", 0, diffs.length)}
        {stat("فصول تأثرت", 0, changedClasses.length)}
        {stat("معلمون تأثروا", 0, touchedTeachers.size)}
        {stat("مناوبات تغيّرت", 0, duties.length)}
        {stat("التعارضات", (ca.data ?? []).filter((x) => !x.overridden).length, (cb.data ?? []).filter((x) => !x.overridden).length)}
      </div>

      {!diffs.length && !duties.length ? (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">الإصداران متطابقان في الحصص والمناوبات.</CardContent></Card>
      ) : null}

      {cls ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">قبل وبعد: {ixB.cls.get(cls)?.name}</CardTitle>
            <ClassPicker options={B.classes.map((c) => ({ id: c.id, label: `${c.name}${changedClasses.includes(c.id) ? " •" : ""}` }))} value={cls} />
          </CardHeader>
          <CardContent className="tt-scope grid gap-4 xl:grid-cols-2">
            <div className="space-y-2 overflow-x-auto"><Badge variant="muted">قبل — {A.version.name}</Badge>{grid(A, ixA, "gone")}</div>
            <div className="space-y-2 overflow-x-auto"><Badge variant="default">بعد — {B.version.name}</Badge>{grid(B, ixB, "")}</div>
          </CardContent>
        </Card>
      ) : null}

      {diffs.length ? (
        <Card><CardHeader><CardTitle className="text-base">تفاصيل الحصص المتغيرة ({diffs.length})</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader><TableRow><TableHead>الفصل</TableHead><TableHead>اليوم</TableHead><TableHead>الحصة</TableHead><TableHead>قبل</TableHead><TableHead>بعد</TableHead></TableRow></TableHeader>
              <TableBody>{diffs.slice(0, 300).map((d, i) => (
                <TableRow key={i}>
                  <TableCell className="font-medium">{ixB.cls.get(d.classroom_id)?.name}</TableCell>
                  <TableCell>{WEEKDAYS[d.weekday]}</TableCell><TableCell className="tabular">{d.period_no}</TableCell>
                  <TableCell className="text-muted-foreground">{desc(ixA, d.a)}</TableCell>
                  <TableCell className="font-medium text-navy">{desc(ixB, d.b)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
            {diffs.length > 300 ? <p className="p-3 text-xs text-muted-foreground">يُعرض أول 300 تغيير.</p> : null}
          </CardContent></Card>
      ) : null}

      {duties.length ? (
        <Card><CardHeader><CardTitle className="text-base">المناوبات المتغيرة ({duties.length})</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader><TableRow><TableHead>الموقع</TableHead><TableHead>اليوم</TableHead><TableHead>قبل</TableHead><TableHead>بعد</TableHead></TableRow></TableHeader>
              <TableBody>{duties.map((d, i) => {
                const r = ixB.req.get(d.req) ?? ixA.req.get(d.req);
                return (
                  <TableRow key={i}>
                    <TableCell>{r ? `${r.period_name} — ${r.location}` : "—"}</TableCell><TableCell>{WEEKDAYS[d.weekday]}</TableCell>
                    <TableCell className="text-muted-foreground">{d.a.map((t) => ixA.tch.get(t)?.short).join("، ") || "—"}</TableCell>
                    <TableCell className="font-medium text-navy">{d.b.map((t) => ixB.tch.get(t)?.short).join("، ") || "—"}</TableCell>
                  </TableRow>
                );
              })}</TableBody>
            </Table>
          </CardContent></Card>
      ) : null}
    </div>
  );
}
