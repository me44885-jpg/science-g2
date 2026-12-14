"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type CSSProperties } from "react";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowRight, Eye, GitCompare, History, Loader2, MousePointerClick, Redo2, ShieldAlert, Undo2, X,
} from "lucide-react";
import { SubjectIcon } from "@/components/sheets/subject-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Label, NativeSelect, Textarea } from "@/components/ui/input";
import type { TEntry, TStage, TimetableData } from "@/lib/timetable";
import { WEEKDAYS, cn, fmtTime } from "@/lib/utils";
import { applyChange, getChangeLog, type Conflict, type LogRow, type Op } from "../../actions";

type Data = Omit<TimetableData, "branding">;
type VConflict = { code: string; message: string; entry_ids: string[]; overridden: boolean; teacher_id: string | null; classroom_id: string | null };
type Step = { label: string; ops: Op[]; inverse: Op[]; action: "move" | "swap" | "teacher" | "duty" };
type Pending = Step & { conflicts: Conflict[]; canOverride: boolean; kind: "do" | "undo" | "redo" };

const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const GAP: Record<string, string> = { break: "الفسحة", prayer: "الصلاة" };

export function Editor({ data, conflicts, canOverride }: { data: Data; conflicts: VConflict[]; canOverride: boolean }) {
  const router = useRouter();
  const vid = data.version.id;
  const [entries, setEntries] = useState<TEntry[]>(data.entries);
  const [duties, setDuties] = useState(data.duties);
  // بعد تحديث الصفحة من الخادم: نعتمد بياناته (مع بقاء سجل التراجع)
  const [src, setSrc] = useState(data);
  if (src !== data) { setSrc(data); setEntries(data.entries); setDuties(data.duties); }

  const [mode, setMode] = useState<"class" | "teacher" | "duty">("class");
  const [stageId, setStageId] = useState(data.stages[0]?.id ?? "");
  const [entity, setEntity] = useState<string>("");
  const [selected, setSelected] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const dragRef = useRef<string | null>(null); // احتياط: بعض المتصفحات لا تنقل بيانات السحب
  const [undo, setUndo] = useState<Step[]>([]);
  const [redo, setRedo] = useState<Step[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState("");
  const [busy, startBusy] = useTransition();
  const [logOpen, setLogOpen] = useState(false);

  /* ---------- فهارس ---------- */
  const ix = useMemo(() => {
    const m = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
    return { stage: m(data.stages), cls: m(data.classes), tch: m(data.teachers), sub: m(data.subjects), room: m(data.rooms), req: m(data.dutyReqs) };
  }, [data]);
  const stage = ix.stage.get(stageId) as TStage | undefined;
  const cols = useMemo(() => stage?.periods.filter((p) => p.kind === "lesson" || p.kind === "break" || p.kind === "prayer") ?? [], [stage]);
  const classes = data.classes.filter((c) => c.stage_id === stageId);
  const teachers = data.teachers.filter((t) => t.stage_ids.includes(stageId));
  const items = mode === "class" ? classes.map((c) => ({ id: c.id, label: c.name })) : teachers.map((t) => ({ id: t.id, label: t.name }));
  const cur = items.some((x) => x.id === entity) ? entity : items[0]?.id ?? "";

  const stageOfClass = useCallback((id: string) => ix.cls.get(id)?.stage_id ?? "", [ix]);
  const slotTime = useCallback((sid: string, p: number) => {
    const per = ix.stage.get(sid)?.periods.find((x) => x.kind === "lesson" && x.period_no === p);
    return per ? [toMin(per.start), toMin(per.end)] as const : null;
  }, [ix]);
  const badIds = useMemo(() => new Set(conflicts.filter((c) => !c.overridden).flatMap((c) => c.entry_ids ?? [])), [conflicts]);
  const openConflicts = conflicts.filter((c) => !c.overridden);

  /* ---------- مشغول؟ (تلميح على العميل؛ الحكم النهائي للخادم) ---------- */
  const teacherBusy = useCallback((teacherId: string | null, sid: string, day: number, p: number, ignore: Set<string>) => {
    if (!teacherId) return null;
    const t = ix.tch.get(teacherId);
    if (t?.workdays.length && !t.workdays.includes(day)) return "ليس يوم عمل للمعلم";
    const tm = slotTime(sid, p); if (!tm) return null;
    const clash = entries.find((e) => e.teacher_id === teacherId && e.weekday === day && !ignore.has(e.id) && (() => {
      const o = slotTime(stageOfClass(e.classroom_id), e.period_no); return o && o[0] < tm[1] && tm[0] < o[1];
    })());
    if (clash) return `المعلم لديه ${ix.sub.get(clash.subject_id)?.name} مع ${ix.cls.get(clash.classroom_id)?.name}`;
    const duty = duties.find((x) => x.teacher_id === teacherId && x.weekday === day && (() => {
      const r = ix.req.get(x.duty_requirement_id); return r && toMin(r.start) < tm[1] && tm[0] < toMin(r.end);
    })());
    if (duty) return `المعلم مناوب: ${ix.req.get(duty.duty_requirement_id)?.location}`;
    // مناوب الفسحة يجب أن يتفرغ في الحصة التي قبلها والتي بعدها
    for (const x of duties) {
      if (x.teacher_id !== teacherId || x.weekday !== day) continue;
      const r = ix.req.get(x.duty_requirement_id);
      if (r && r.stage_id === sid && (r.free_before === p || r.free_after === p))
        return `مناوب ${r.location} ويجب أن يتفرغ في الحصة ${p}`;
    }
    return null;
  }, [entries, duties, ix, slotTime, stageOfClass]);

  /* ---------- تخطيط النقل/التبديل على مستوى الفصل ---------- */
  const plan = useCallback((id: string, day: number, p: number): { ops: Op[]; inverse: Op[]; action: "move" | "swap"; label: string } | { error: string } | null => {
    const e = entries.find((x) => x.id === id); if (!e) return null;
    const st = ix.stage.get(stageOfClass(e.classroom_id)); if (!st) return null;
    const lessons = st.periods.filter((x) => x.kind === "lesson");
    const pos = (n: number) => lessons.findIndex((x) => x.period_no === n);
    const adjacent = (a: number, b: number) => { const pa = st.periods.find((x) => x.period_no === a && x.kind === "lesson"), pb = st.periods.find((x) => x.period_no === b && x.kind === "lesson"); return !!pa && !!pb && pb.seq === pa.seq + 1; };
    const clsE = entries.filter((x) => x.classroom_id === e.classroom_id);
    const G = (e.block_id ? clsE.filter((x) => x.block_id === e.block_id) : [e]).sort((a, b) => pos(a.period_no) - pos(b.period_no));
    const off = G.findIndex((x) => x.id === e.id);
    const startIdx = pos(p) - off;
    const T = G.map((_, i) => lessons[startIdx + i]?.period_no);
    if (T.some((x) => x == null)) return { error: "لا تتسع الحصة المتصلة في هذا الموضع" };
    if (G.length > 1 && !adjacent(T[0]!, T[1]!)) return { error: "الحصة المتصلة لا تُوضع حول فسحة أو صلاة؛ اختر حصتين متجاورتين" };
    const S = G.map((x) => x.period_no), sDay = G[0].weekday;
    if (sDay === day && S.every((x, i) => x === T[i])) return null;
    const gIds = new Set(G.map((x) => x.id));
    const occ = T.map((t) => clsE.find((x) => x.weekday === day && x.period_no === t && !gIds.has(x.id))).filter(Boolean) as TEntry[];
    for (const o of occ) {
      if (o.block_id && !occ.some((x) => x.id !== o.id && x.block_id === o.block_id))
        return { error: "لا يمكن تقسيم حصة متصلة؛ انقلها كاملة أو بدّلها بحصة متصلة" };
    }
    const freed = S.filter((s) => !(sDay === day && T.includes(s)));
    if (occ.length > freed.length) return { error: "لا توجد خانات كافية للتبديل" };
    const occSorted = [...occ].sort((a, b) => pos(a.period_no) - pos(b.period_no));
    const ops: Op[] = [
      ...G.map((x, i) => ({ op: "move" as const, id: x.id, weekday: day, period_no: T[i]! })),
      ...occSorted.map((o, i) => ({ op: "move" as const, id: o.id, weekday: sDay, period_no: freed[i] })),
    ];
    const inverse: Op[] = [...G, ...occSorted].map((x) => ({ op: "move" as const, id: x.id, weekday: x.weekday, period_no: x.period_no }));
    const nm = (x: TEntry) => `${ix.sub.get(x.subject_id)?.name} (${ix.cls.get(x.classroom_id)?.name})`;
    const label = occ.length
      ? `تبديل ${nm(e)} مع ${occSorted.map((o) => ix.sub.get(o.subject_id)?.name).join(" و")}`
      : `نقل ${nm(e)} إلى ${WEEKDAYS[day]} ح${T[0]}`;
    return { ops, inverse, action: occ.length ? "swap" : "move", label };
  }, [entries, ix, stageOfClass]);

  /* ---------- التنفيذ ---------- */
  const applyLocal = (ops: Op[], override?: string) => {
    setEntries((es) => es.map((e) => {
      let n = e;
      for (const o of ops) {
        if (o.id !== e.id) continue;
        if (o.op === "move") n = { ...n, weekday: o.weekday, period_no: o.period_no };
        if (o.op === "teacher") n = { ...n, teacher_id: o.teacher_id };
      }
      return override && n !== e ? { ...n, is_override: true, override_reason: override } : n;
    }));
    setDuties((ds) => ds.map((d) => {
      const o = ops.find((x) => x.op === "duty_teacher" && x.id === d.id);
      return o && o.op === "duty_teacher" ? { ...d, teacher_id: o.teacher_id, is_override: override ? true : d.is_override } : d;
    }));
  };

  const run = (step: Step, kind: Pending["kind"], why?: string) => startBusy(async () => {
    const ops = kind === "undo" ? step.inverse : step.ops;
    const action = kind === "do" ? step.action : kind;
    const r = await applyChange({ version: vid, ops, reason: why, action });
    if (r.error) { toast.error(r.error); if (/غير موجودة|حدّث/.test(r.error)) router.refresh(); return; }
    if (!r.applied) { setReason(""); setPending({ ...step, conflicts: r.conflicts ?? [], canOverride: !!r.can_override, kind }); return; }
    applyLocal(ops, why);
    setPending(null);
    if (kind === "undo") { setUndo((u) => u.slice(0, -1)); setRedo((x) => [...x, step]); toast.success(`تراجع: ${step.label}`); }
    else if (kind === "redo") { setRedo((x) => x.slice(0, -1)); setUndo((u) => [...u, step]); toast.success(`إعادة: ${step.label}`); }
    else { setUndo((u) => [...u, step]); setRedo([]); toast.success(why ? `${step.label} (بتجاوز إداري مسجَّل)` : step.label); }
    setSelected(null);
    router.refresh();
  });

  const drop = (id: string, day: number, p: number) => {
    const pl = plan(id, day, p);
    if (!pl) return;
    if ("error" in pl) { toast.error(pl.error); return; }
    run(pl, "do");
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || busy || pending) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey && undo.length) { e.preventDefault(); run(undo[undo.length - 1], "undo"); }
      if ((e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) && redo.length) { e.preventDefault(); run(redo[redo.length - 1], "redo"); }
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  /* ---------- الشبكة ---------- */
  const shown = mode === "class" ? entries.filter((e) => e.classroom_id === cur)
    : entries.filter((e) => e.teacher_id === cur && stageOfClass(e.classroom_id) === stageId);
  const at = new Map<string, TEntry[]>();
  for (const e of shown) at.set(`${e.weekday}-${e.period_no}`, [...(at.get(`${e.weekday}-${e.period_no}`) ?? []), e]);
  const moving = entries.find((e) => e.id === (dragId ?? selected));
  const hint = (day: number, p: number): { ok: boolean; why?: string } | null => {
    if (!moving) return null;
    const pl = plan(moving.id, day, p);
    if (!pl) return null;
    if ("error" in pl) return { ok: false, why: pl.error };
    const ignore = new Set(pl.ops.map((o) => o.id));
    for (const o of pl.ops) {
      if (o.op !== "move") continue;
      const e = entries.find((x) => x.id === o.id)!;
      const b = teacherBusy(e.teacher_id, stageOfClass(e.classroom_id), o.weekday, o.period_no, ignore);
      if (b) return { ok: false, why: `${ix.tch.get(e.teacher_id ?? "")?.short}: ${b}` };
    }
    return { ok: true, why: pl.label };
  };

  const sel = entries.find((e) => e.id === selected);
  const selBlock = sel?.block_id ? entries.filter((x) => x.block_id === sel.block_id) : sel ? [sel] : [];

  return (
    <div className="space-y-4">
      {/* الرأس */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">تعديل الجدول</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {data.version.name} <Badge variant="warning">مسودة</Badge>
            {openConflicts.length ? <Badge variant="destructive"><AlertTriangle className="size-3" /> {openConflicts.length} تعارض</Badge> : <Badge variant="success">بلا تعارضات</Badge>}
            {busy ? <Loader2 className="size-4 animate-spin text-primary" /> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!undo.length || busy} onClick={() => run(undo[undo.length - 1], "undo")} title={undo.at(-1)?.label}><Undo2 /> تراجع</Button>
          <Button variant="outline" disabled={!redo.length || busy} onClick={() => run(redo[redo.length - 1], "redo")} title={redo.at(-1)?.label}><Redo2 /> إعادة</Button>
          <Button variant="outline" onClick={() => setLogOpen(true)}><History /> سجل التغييرات</Button>
          {data.version.parent_version_id ? <Button variant="outline" asChild><Link href={`/versions/compare?a=${data.version.parent_version_id}&b=${vid}`}><GitCompare /> قبل/بعد</Link></Button> : null}
          <Button variant="outline" asChild><Link href={`/timetables?v=${vid}`}><Eye /> عرض</Link></Button>
          <Button variant="ghost" asChild><Link href="/versions"><ArrowRight /> الإصدارات</Link></Button>
        </div>
      </div>

      {/* أدوات الاختيار */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3 shadow-sm">
        <div className="flex gap-1 rounded-lg bg-muted p-1" role="tablist">
          {([["class", "حسب الفصل"], ["teacher", "حسب المعلم"], ["duty", "المناوبات"]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setSelected(null); }}
              className={cn("rounded-md px-3 py-1.5 text-sm font-semibold", mode === k ? "bg-primary text-white shadow-sm" : "text-muted-foreground")}>{l}</button>
          ))}
        </div>
        <NativeSelect aria-label="المرحلة" className="w-40" value={stageId} onChange={(e) => { setStageId(e.target.value); setSelected(null); }}>
          {data.stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </NativeSelect>
        {mode !== "duty" ? (
          <NativeSelect aria-label={mode === "class" ? "الفصل" : "المعلم"} className="w-56" value={cur} onChange={(e) => { setEntity(e.target.value); setSelected(null); }}>
            {items.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </NativeSelect>
        ) : null}
        <p className="ms-auto flex items-center gap-1.5 text-xs text-muted-foreground"><MousePointerClick className="size-4" />
          {mode === "duty" ? "غيّر المناوب من القائمة؛ تظهر علامة ⚠ بجانب غير المتفرغين." : "اسحب الحصة إلى خانة أخرى، أو انقر الحصة ثم الخانة. الخانة المشغولة تُبدَّل."}</p>
      </div>

      {mode === "duty" && stage ? (
        <DutyEditor data={data} duties={duties} stage={stage} ix={ix} teacherBusyAt={(tid, day, r) => {
          const tm = [toMin(r.start), toMin(r.end)];
          const t = ix.tch.get(tid);
          if (t?.workdays.length && !t.workdays.includes(day)) return "ليس يوم عمل";
          const l = entries.find((e) => e.teacher_id === tid && e.weekday === day && (() => { const o = slotTime(stageOfClass(e.classroom_id), e.period_no); return o && o[0] < tm[1] && tm[0] < o[1]; })());
          if (l) return "لديه حصة";
          const d2 = duties.find((x) => x.teacher_id === tid && x.weekday === day && x.duty_requirement_id !== r.id && (() => { const q = ix.req.get(x.duty_requirement_id); return q && toMin(q.start) < tm[1] && tm[0] < toMin(q.end); })());
          return d2 ? "مناوب في موقع آخر" : null;
        }} onChange={(d, tid) => {
          const r = ix.req.get(d.duty_requirement_id);
          run({ label: `مناوبة ${WEEKDAYS[d.weekday]} — ${r?.location}: ${ix.tch.get(tid)?.short}`, action: "duty",
            ops: [{ op: "duty_teacher", id: d.id, teacher_id: tid }], inverse: [{ op: "duty_teacher", id: d.id, teacher_id: d.teacher_id }] }, "do");
        }} disabled={busy} />
      ) : stage ? (
        <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
          <div className="tt-scope overflow-x-auto rounded-2xl border bg-card p-3 shadow-sm">
            <table className="tt editor min-w-[760px]">
              <thead>
                <tr>
                  <th className="corner day">اليوم</th>
                  {cols.map((p) => p.kind === "lesson"
                    ? <th key={p.seq}>{p.label?.replace("الحصة ", "")}<small><span dir="ltr">{fmtTime(p.start)} – {fmtTime(p.end)}</span></small></th>
                    : <th key={p.seq} className={`gap ${p.kind}`}><span className="vt">{GAP[p.kind]}</span></th>)}
                </tr>
              </thead>
              <tbody>
                {stage.days.map((day, di) => (
                  <tr key={day}>
                    <th className="day">{WEEKDAYS[day]}</th>
                    {cols.map((p) => {
                      if (p.kind !== "lesson") return di === 0 ? <td key={p.seq} className={`gap ${p.kind}`} rowSpan={stage.days.length} /> : null;
                      const es = at.get(`${day}-${p.period_no}`) ?? [];
                      const h = moving ? hint(day, p.period_no!) : null;
                      return (
                        <td key={p.seq} data-slot={`${day}-${p.period_no}`}
                          className={cn("slot", h && (h.ok ? "ok" : "no"))} title={h?.why}
                          onDragOver={(ev) => { ev.preventDefault(); ev.dataTransfer.dropEffect = "move"; }}
                          onDrop={(ev) => { ev.preventDefault(); const id = ev.dataTransfer.getData("text/plain") || dragRef.current; dragRef.current = null; setDragId(null); if (id) drop(id, day, p.period_no!); }}
                          onClick={() => { if (selected && !es.some((e) => e.id === selected)) drop(selected, day, p.period_no!); }}>
                          {es.map((e) => {
                            const s = ix.sub.get(e.subject_id);
                            const sub2 = mode === "class" ? ix.tch.get(e.teacher_id ?? "")?.short ?? "بلا معلم" : ix.cls.get(e.classroom_id)?.name;
                            return (
                              <div key={e.id} draggable={!busy} data-entry={e.id}
                                onDragStart={(ev) => { ev.dataTransfer.setData("text/plain", e.id); ev.dataTransfer.effectAllowed = "move"; dragRef.current = e.id; setDragId(e.id); }}
                                onDragEnd={() => { setTimeout(() => { dragRef.current = null; }, 0); setDragId(null); }}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  if (selected && selected !== e.id && !selBlock.some((x) => x.id === e.id)) drop(selected, day, p.period_no!);
                                  else setSelected(selected === e.id ? null : e.id);
                                }}
                                className={cn("c cursor-grab active:cursor-grabbing", e.block_id && "dbl", e.is_override && "ovr", badIds.has(e.id) && "bad",
                                  (selected === e.id || selBlock.some((x) => x.id === e.id)) && "picked")}
                                style={{ "--c": s?.color ?? undefined } as CSSProperties}>
                                <b><SubjectIcon name={s?.name} code={s?.code} color={s?.color} />{s?.name}{e.block_id ? <span className="ms-1 text-[9px] text-muted-foreground">⟷</span> : null}</b>
                                <span>{sub2}</span>
                              </div>
                            );
                          })}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><i className="inline-block size-3 rounded bg-success/30" /> خانة متاحة</span>
              <span className="flex items-center gap-1"><i className="inline-block size-3 rounded bg-destructive/25" /> تعارض متوقع</span>
              <span className="flex items-center gap-1"><i className="inline-block size-3 rounded border-2 border-dashed border-brand-orange" /> تجاوز إداري</span>
              <span className="flex items-center gap-1"><i className="inline-block size-3 rounded ring-2 ring-destructive" /> تعارض قائم</span>
              <span>⟷ حصة متصلة تُنقل كاملة</span>
            </div>
          </div>

          {/* اللوحة الجانبية */}
          <aside className="space-y-3">
            {sel ? (
              <EntryPanel e={sel} block={selBlock} ix={ix} data={data} busyFor={(tid) => {
                const ig = new Set(selBlock.map((x) => x.id));
                return selBlock.map((x) => teacherBusy(tid, stageOfClass(x.classroom_id), x.weekday, x.period_no, ig)).find(Boolean) ?? null;
              }} onTeacher={(tid) => {
                run({ label: `معلم ${ix.sub.get(sel.subject_id)?.name} (${ix.cls.get(sel.classroom_id)?.name}): ${ix.tch.get(tid ?? "")?.short ?? "بلا معلم"}`, action: "teacher",
                  ops: selBlock.map((x) => ({ op: "teacher" as const, id: x.id, teacher_id: tid })),
                  inverse: selBlock.map((x) => ({ op: "teacher" as const, id: x.id, teacher_id: x.teacher_id })) }, "do");
              }} onClose={() => setSelected(null)} disabled={busy} />
            ) : (
              <div className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground shadow-sm">انقر أي حصة لعرض تفاصيلها وتغيير معلمها، ثم انقر خانة أخرى لنقلها.</div>
            )}
            {openConflicts.length ? (
              <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 shadow-sm">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-destructive"><AlertTriangle className="size-4" /> تعارضات قائمة ({openConflicts.length})</p>
                <ul className="max-h-56 space-y-1 overflow-y-auto text-xs">{openConflicts.slice(0, 30).map((c, i) => <li key={i}>• {c.message}</li>)}</ul>
                <p className="mt-2 text-xs text-muted-foreground">لا يُعتمد الجدول قبل معالجتها.</p>
              </div>
            ) : null}
            {undo.length ? (
              <div className="rounded-2xl border bg-card p-4 shadow-sm">
                <p className="mb-2 text-sm font-semibold text-navy">تعديلات هذه الجلسة</p>
                <ol className="space-y-1 text-xs text-muted-foreground">{[...undo].reverse().slice(0, 8).map((s, i) => <li key={i}>{s.label}</li>)}</ol>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}

      {/* نافذة التعارض */}
      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent title="التغيير يسبب تعارضًا إلزاميًا" description="لم يُطبَّق التغيير. راجع التعارضات أدناه." className="max-w-xl">
          {pending ? (
            <div className="space-y-4">
              <p className="rounded-lg bg-muted px-3 py-2 text-sm font-medium">{pending.label}</p>
              <ul className="space-y-2">
                {pending.conflicts.map((c, i) => (
                  <li key={i} className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 text-sm">
                    <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
                    <div><p className="font-medium">{c.message}</p>
                      <p className="text-xs text-muted-foreground">{[c.teacher, c.classroom, c.room].filter(Boolean).join(" · ")}</p></div>
                  </li>
                ))}
              </ul>
              {pending.canOverride && canOverride ? (
                <div className="space-y-2 rounded-lg border border-brand-orange/40 bg-brand-orange/5 p-3">
                  <Label htmlFor="ovr">تجاوز إداري (يُسجَّل باسمك مع السبب)</Label>
                  <Textarea id="ovr" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: اتفاق مع المعلم على تبادل مؤقت" />
                  <Button variant="destructive" disabled={reason.trim().length < 5 || busy} onClick={() => run(pending, pending.kind, reason.trim())}>
                    {busy ? <Loader2 className="animate-spin" /> : <ShieldAlert />} تطبيق مع التجاوز
                  </Button>
                </div>
              ) : <p className="text-sm text-muted-foreground">لا تملك صلاحية تجاوز القيود الإلزامية؛ اختر موضعًا آخر أو اطلب ذلك من مدير النظام.</p>}
              <Button variant="outline" onClick={() => setPending(null)}>إلغاء</Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ChangeLog open={logOpen} onOpenChange={setLogOpen} version={vid} />
    </div>
  );
}

/* ---------------------------------------------------------- تفاصيل الحصة */
type Ix = {
  stage: Map<string, TStage>; cls: Map<string, Data["classes"][number]>; tch: Map<string, Data["teachers"][number]>;
  sub: Map<string, Data["subjects"][number]>; room: Map<string, Data["rooms"][number]>; req: Map<string, Data["dutyReqs"][number]>;
};
function EntryPanel({ e, block, ix, data, busyFor, onTeacher, onClose, disabled }: {
  e: TEntry; block: TEntry[]; ix: Ix; data: Data; busyFor: (tid: string) => string | null;
  onTeacher: (tid: string | null) => void; onClose: () => void; disabled: boolean;
}) {
  const s = ix.sub.get(e.subject_id);
  const qualified = data.teachers.filter((t) => t.subject_ids.includes(e.subject_id));
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm" style={{ borderTop: `4px solid ${s?.color ?? "#00876d"}` }}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 font-semibold text-navy"><SubjectIcon name={s?.name} code={s?.code} color={s?.color} size={16} />{s?.name}</p>
          <p className="text-xs text-muted-foreground">{ix.cls.get(e.classroom_id)?.name} · {WEEKDAYS[e.weekday]} · الحصة {block.map((x) => x.period_no).sort().join(" و")}</p>
        </div>
        <button aria-label="إغلاق" onClick={onClose} className="rounded p-1 hover:bg-muted"><X className="size-4" /></button>
      </div>
      {block.length > 1 ? <Badge variant="navy">حصة متصلة — تُنقل وتُسند كاملة</Badge> : null}
      {e.room_id ? <p className="text-xs">الغرفة: <b>{ix.room.get(e.room_id)?.name}</b></p> : null}
      {e.is_override ? <p className="rounded-md bg-brand-orange/10 p-2 text-xs text-brand-orange">تجاوز إداري: {e.override_reason}</p> : null}
      <div className="space-y-1.5">
        <Label htmlFor="ed-teacher">المعلم (المؤهلون للمادة فقط)</Label>
        <NativeSelect id="ed-teacher" value={e.teacher_id ?? ""} disabled={disabled} onChange={(ev) => onTeacher(ev.target.value || null)}>
          {!e.teacher_id ? <option value="">— بلا معلم —</option> : null}
          {qualified.map((t) => { const b = t.id === e.teacher_id ? null : busyFor(t.id); return <option key={t.id} value={t.id}>{t.name}{b ? ` ⚠ ${b}` : ""}</option>; })}
        </NativeSelect>
      </div>
    </div>
  );
}

/* ------------------------------------------------------- محرر المناوبات */
function DutyEditor({ data, duties, stage, ix, teacherBusyAt, onChange, disabled }: {
  data: Data; duties: Data["duties"]; stage: TStage; ix: Ix; disabled: boolean;
  teacherBusyAt: (tid: string, day: number, r: Data["dutyReqs"][number]) => string | null;
  onChange: (d: Data["duties"][number], tid: string) => void;
}) {
  const reqs = data.dutyReqs.filter((r) => r.stage_id === stage.id);
  const pool = data.teachers.filter((t) => t.can_duty && t.stage_ids.includes(stage.id));
  const load = new Map<string, number>(); for (const d of duties) load.set(d.teacher_id, (load.get(d.teacher_id) ?? 0) + 1);
  return (
    <div className="tt-scope overflow-x-auto rounded-2xl border bg-card p-3 shadow-sm">
      <table className="tt duty min-w-[900px]">
        <thead>
          <tr><th className="corner day">اليوم</th>{reqs.map((r) => <th key={r.id}>{r.location}<small>{r.period_name} · <span dir="ltr">{fmtTime(r.start)}–{fmtTime(r.end)}</span></small></th>)}</tr>
        </thead>
        <tbody>
          {stage.days.map((day) => (
            <tr key={day}>
              <th className="day">{WEEKDAYS[day]}</th>
              {reqs.map((r) => {
                if (!r.weekdays.includes(day)) return <td key={r.id} className="off" />;
                const ds = duties.filter((x) => x.duty_requirement_id === r.id && x.weekday === day);
                return (
                  <td key={r.id} className="p-1">
                    <div className="grid gap-1">
                      {ds.map((d) => (
                        <select key={d.id} aria-label={`مناوب ${WEEKDAYS[day]} ${r.location}`} disabled={disabled} value={d.teacher_id}
                          onChange={(ev) => onChange(d, ev.target.value)}
                          className={cn("h-7 w-full rounded-md border bg-card px-1 text-[11px]", d.is_override && "border-dashed border-brand-orange")}>
                          {pool.map((t) => { const b = t.id === d.teacher_id ? null : teacherBusyAt(t.id, day, r);
                            return <option key={t.id} value={t.id}>{t.short} ({load.get(t.id) ?? 0}){b ? ` ⚠ ${b}` : ""}</option>; })}
                        </select>
                      ))}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted-foreground">الرقم بجانب الاسم = عدد مناوبات المعلم الأسبوعية الحالية، لمساعدتك على التوزيع العادل. ({ix.stage.get(stage.id)?.name})</p>
    </div>
  );
}

/* ------------------------------------------------------- سجل التغييرات */
const ACTIONS: Record<string, string> = { move: "نقل", swap: "تبديل", teacher: "تغيير معلم", duty: "مناوبة", undo: "تراجع", redo: "إعادة", copy: "إنشاء نسخة" };
function ChangeLog({ open, onOpenChange, version }: { open: boolean; onOpenChange: (o: boolean) => void; version: string }) {
  const [rows, setRows] = useState<LogRow[] | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    getChangeLog(version).then((r) => { if (!live) return; if (r.error) toast.error(r.error); setRows(r.rows ?? []); });
    return () => { live = false; };
  }, [open, version]);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) setRows(null); onOpenChange(o); }}>
      <DialogContent title="سجل تغييرات الإصدار" description="كل تعديل يدوي يُحفظ بقيمه قبل وبعد واسم من نفّذه." className="max-w-2xl">
        {!rows ? <Loader2 className="mx-auto animate-spin text-primary" /> : !rows.length ? <p className="text-sm text-muted-foreground">لا توجد تعديلات يدوية بعد.</p> : (
          <ol className="space-y-2">
            {rows.map((r) => (
              <li key={r.id} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={r.action === "undo" ? "muted" : "navy"}>{ACTIONS[r.action] ?? r.action}</Badge>
                  <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString("ar-SA-u-nu-latn-ca-gregory", { dateStyle: "short", timeStyle: "short" })} · {r.actor ?? "—"}</span>
                  {r.override_reason ? <Badge variant="destructive">تجاوز: {r.override_reason}</Badge> : null}
                </div>
                <ul className="mt-1 space-y-0.5 text-xs">{r.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}

