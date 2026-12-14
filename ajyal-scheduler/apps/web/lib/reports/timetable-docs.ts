import type { Period, TDutyReq, TEntry, TStage, TimetableData } from "@/lib/timetable";
import { WEEKDAYS, fmtTime } from "@/lib/utils";
import type { DocBlock, DocCell, DocPage, DocValue } from "./doc";

/* صفحات الجداول (فصل، معلم، غرفة، العام، المناوبات، التوقيت) بنموذج المستند العام.
   تطابق أوراق components/sheets/sheets.tsx في المحتوى والترتيب. */

const GAP_LABEL: Record<string, string> = { break: "الفسحة", prayer: "الصلاة", assembly: "الطابور" };
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const span = (a?: string, b?: string) => `${fmtTime(a)} – ${fmtTime(b)}`;

export type TimetableView = "class" | "teacher" | "room" | "stage-classes" | "stage-teachers" | "duty" | "timing";

function ix(d: TimetableData) {
  const by = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
  const cls = by(d.classes);
  return { cls, tch: by(d.teachers), sub: by(d.subjects), room: by(d.rooms), req: by(d.dutyReqs), stage: by(d.stages),
    stageOfClass: (id: string) => cls.get(id)?.stage_id };
}
type Ix = ReturnType<typeof ix>;

/* ------------------------------------------------------ الشبكة الأسبوعية */
function weekGrid(st: TStage, entries: TEntry[], render: (e: TEntry) => DocCell, opts: {
  offDays?: Set<number>; duties?: (day: number, p: Period) => string[];
} = {}): DocBlock {
  const cols = st.periods.filter((p) => p.kind === "lesson" || p.kind === "break" || p.kind === "prayer");
  const at = new Map<string, TEntry[]>();
  for (const e of entries) at.set(`${e.weekday}-${e.period_no}`, [...(at.get(`${e.weekday}-${e.period_no}`) ?? []), e]);
  const perDay = new Set(cols.filter((p) => p.kind !== "lesson" && st.days.some((d) => opts.duties?.(d, p).length)).map((p) => p.seq));

  const head: DocValue[] = [{ t: "اليوم", k: "head" }, ...cols.map((p): DocCell => p.kind === "lesson"
    ? { t: p.label ?? `الحصة ${p.period_no}`, s: span(p.start, p.end), k: "head" }
    : { t: GAP_LABEL[p.kind] ?? p.label ?? "", k: "head" })];
  const rows: DocValue[][] = [head];
  st.days.forEach((day, di) => {
    const row: DocValue[] = [{ t: WEEKDAYS[day], k: "day" }];
    for (let i = 0; i < cols.length; i++) {
      const p = cols[i];
      if (p.kind !== "lesson") {
        if (perDay.has(p.seq)) {
          const ds = opts.duties?.(day, p) ?? [];
          row.push(ds.length ? { t: "مناوبة", s: ds.join("، "), k: "duty" } : { k: "gap" });
        } else row.push(di === 0 ? { t: p.label ?? GAP_LABEL[p.kind], k: "gap", rs: st.days.length } : null);
        continue;
      }
      const es = at.get(`${day}-${p.period_no}`) ?? [];
      const nx = cols[i + 1];
      const blk = es.length === 1 && es[0].block_id && nx?.kind === "lesson"
        && (at.get(`${day}-${nx.period_no}`) ?? []).some((x) => x.block_id === es[0].block_id);
      if (!es.length) row.push(opts.offDays?.has(day) ? { k: "off" } : "");
      else {
        const c = render(es[0]);
        if (es.length > 1) c.g = [c.g, `+${es.length - 1}`].filter(Boolean).join(" ");
        row.push(blk ? { ...c, cs: 2 } : c);
      }
      if (blk) { row.push(null); i++; }
    }
    rows.push(row);
  });
  const widths = [1.1, ...cols.map((p) => (p.kind === "lesson" ? 1 : perDay.has(p.seq) ? 0.9 : 0.42))];
  return { type: "grid", rows, header_rows: 1, col_widths: widths, row_mm: 17 };
}

const lesson = (color: string | null | undefined, t?: string, s?: string, g?: string | null): DocCell =>
  ({ t: t ?? "", s: s || undefined, g: g || undefined, c: color ?? "#64748b", k: "lesson" });

/* ------------------------------------------------------------------ الصفحات */
function classPage(d: TimetableData, x: Ix, classId: string): DocPage | null {
  const c = x.cls.get(classId); if (!c) return null;
  const st = x.stage.get(c.stage_id)!;
  const es = d.entries.filter((e) => e.classroom_id === classId);
  const home = c.homeroom_teacher_id ? x.tch.get(c.homeroom_teacher_id) : null;
  const notes = (c.print_notes ?? "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const blocks: DocBlock[] = [weekGrid(st, es, (e) => {
    const s = x.sub.get(e.subject_id), t = e.teacher_id ? x.tch.get(e.teacher_id) : null, r = e.room_id ? x.room.get(e.room_id) : null;
    return lesson(s?.color, s?.name, [t?.short, r?.name].filter(Boolean).join(" · "), s?.tag);
  })];
  if (notes.length) blocks.push({ type: "list", title: "ملاحظات", items: notes });
  return { title: `جدول الفصل ${c.name}`, sheet: c.name, pill: st.name,
    meta: [["عدد الحصص", es.length], ...(home ? [["رائد الفصل", home.name] as [string, string]] : [])], blocks };
}

function dutyOverlaps(r: TDutyReq, p: Period) {
  return toMin(r.start) < toMin(p.end) && toMin(p.start) < toMin(r.end);
}

function teacherPage(d: TimetableData, x: Ix, teacherId: string): DocPage | null {
  const t = x.tch.get(teacherId); if (!t) return null;
  const es = d.entries.filter((e) => e.teacher_id === teacherId);
  const ds = d.duties.filter((y) => y.teacher_id === teacherId);
  const stageIds = new Set([...t.stage_ids, ...es.map((e) => x.stageOfClass(e.classroom_id)!),
    ...ds.map((y) => x.req.get(y.duty_requirement_id)?.stage_id).filter(Boolean) as string[]]);
  const stages = d.stages.filter((s) => stageIds.has(s.id));
  const off = new Set([0, 1, 2, 3, 4].filter((w) => t.workdays.length && !t.workdays.includes(w)));
  const shared = stages.length > 1;
  const subjects = [...new Set(es.map((e) => x.sub.get(e.subject_id)?.name))].filter(Boolean).join("، ");
  const blocks: DocBlock[] = stages.map((st) => {
    const mine = es.filter((e) => x.stageOfClass(e.classroom_id) === st.id);
    const g = weekGrid(st, mine, (e) => {
      const s = x.sub.get(e.subject_id), r = e.room_id ? x.room.get(e.room_id) : null;
      return lesson(s?.color, x.cls.get(e.classroom_id)?.name, [s?.name, r?.name].filter(Boolean).join(" · "));
    }, { offDays: off, duties: (day, p) => ds.filter((y) => {
      const r = x.req.get(y.duty_requirement_id); return r && y.weekday === day && r.stage_id === st.id && dutyOverlaps(r, p);
    }).map((y) => x.req.get(y.duty_requirement_id)!.location) });
    return shared ? { ...g, title: `${st.name} — ${mine.length} حصة`, row_mm: 10.5 } : g;
  });
  if (ds.length) {
    const rows = [...ds].sort((a, b) => a.weekday - b.weekday || (x.req.get(a.duty_requirement_id)?.start ?? "").localeCompare(x.req.get(b.duty_requirement_id)?.start ?? ""));
    blocks.push({ type: "list", title: "المناوبات الأسبوعية", items: rows.map((y) => {
      const r = x.req.get(y.duty_requirement_id);
      return `${WEEKDAYS[y.weekday]} · ${r?.period_name ?? ""}${r?.group ? ` (${r.group})` : ""} · ${r?.location ?? ""} · ${span(r?.start, r?.end)}`;
    }) });
  }
  return { title: `جدول المعلم ${t.name}`, sheet: t.short, pill: shared ? `مشترك: ${stages.map((s) => s.name).join(" + ")}` : stages[0]?.name,
    meta: [["الحصص", es.length], ["المناوبات", ds.length], ...(subjects ? [["المواد", subjects] as [string, string]] : [])], blocks };
}

function roomPage(d: TimetableData, x: Ix, roomId: string): DocPage | null {
  const r = x.room.get(roomId); if (!r) return null;
  const es = d.entries.filter((e) => e.room_id === roomId);
  const stages = d.stages.filter((s) => es.some((e) => x.stageOfClass(e.classroom_id) === s.id));
  return { title: `جدول ${r.name}`, sheet: r.name, pill: "غرفة / مرفق", meta: [["عدد الحصص", es.length]],
    blocks: stages.length ? stages.map((st) => ({ ...weekGrid(st, es.filter((e) => x.stageOfClass(e.classroom_id) === st.id), (e) => {
      const s = x.sub.get(e.subject_id), t = e.teacher_id ? x.tch.get(e.teacher_id) : null;
      return lesson(s?.color, x.cls.get(e.classroom_id)?.name, [s?.name, t?.short].filter(Boolean).join(" · "));
    }), title: st.name })) : [{ type: "list", items: ["لا توجد حصص في هذه الغرفة."] }] };
}

function denseHead(st: TStage, first: string, total?: boolean): DocValue[][] {
  const lessons = st.periods.filter((p) => p.kind === "lesson");
  const r1: DocValue[] = [{ t: first, k: "head", rs: 2 }];
  for (const day of st.days) r1.push({ t: WEEKDAYS[day], k: "head", cs: lessons.length }, ...Array(lessons.length - 1).fill(null));
  if (total) r1.push({ t: "النصاب", k: "head", rs: 2 });
  const r2: DocValue[] = [null, ...st.days.flatMap(() => lessons.map((p): DocCell => ({ t: String(p.period_no), k: "head" })))];
  if (total) r2.push(null);
  return [r1, r2];
}

function generalClassesPage(d: TimetableData, x: Ix, stageId: string): DocPage | null {
  const st = x.stage.get(stageId); if (!st) return null;
  const lessons = st.periods.filter((p) => p.kind === "lesson");
  const classes = d.classes.filter((c) => c.stage_id === stageId);
  const at = new Map(d.entries.map((e) => [`${e.classroom_id}-${e.weekday}-${e.period_no}`, e]));
  const rows = [...denseHead(st, "الفصل"), ...classes.map((c): DocValue[] => [{ t: c.name, k: "day" },
    ...st.days.flatMap((day) => lessons.map((p): DocValue => {
      const e = at.get(`${c.id}-${day}-${p.period_no}`); if (!e) return "";
      const s = x.sub.get(e.subject_id), t = e.teacher_id ? x.tch.get(e.teacher_id) : null;
      return lesson(s?.color, s?.name, t?.short);
    }))])];
  return { title: "الجدول العام للفصول", sheet: `العام فصول ${st.name}`, pill: st.name, meta: [["عدد الفصول", classes.length]],
    blocks: [{ type: "grid", rows, header_rows: 2, dense: true, row_mm: Math.min(14, 215 / Math.max(classes.length, 1)),
      col_widths: [2.2, ...st.days.flatMap(() => lessons.map(() => 1))] }] };
}

function generalTeachersPage(d: TimetableData, x: Ix, stageId: string): DocPage | null {
  const st = x.stage.get(stageId); if (!st) return null;
  const lessons = st.periods.filter((p) => p.kind === "lesson");
  const es = d.entries.filter((e) => x.stageOfClass(e.classroom_id) === stageId && e.teacher_id);
  const teachers = d.teachers.filter((t) => t.stage_ids.includes(stageId) || es.some((e) => e.teacher_id === t.id));
  const at = new Map(es.map((e) => [`${e.teacher_id}-${e.weekday}-${e.period_no}`, e]));
  const rows = [...denseHead(st, "المعلم", true), ...teachers.map((t): DocValue[] => [
    { t: `${t.name}${t.stage_ids.length > 1 ? " ◆" : ""}`, k: "day" },
    ...st.days.flatMap((day) => lessons.map((p): DocValue => {
      const e = at.get(`${t.id}-${day}-${p.period_no}`); if (!e) return "";
      return lesson(x.sub.get(e.subject_id)?.color, x.cls.get(e.classroom_id)?.name);
    })),
    { t: String(es.filter((e) => e.teacher_id === t.id).length), k: "total" }])];
  return { title: "الجدول العام للمعلمين", sheet: `العام معلمون ${st.name}`, pill: st.name,
    meta: [["عدد المعلمين", teachers.length], ["◆", "معلم مشترك بين المراحل"]],
    blocks: [{ type: "grid", rows, header_rows: 2, dense: true, row_mm: Math.min(12, 215 / Math.max(teachers.length, 1)),
      col_widths: [3.2, ...st.days.flatMap(() => lessons.map(() => 1)), 1.3] }] };
}

function dutyPage(d: TimetableData, x: Ix, stageId: string): DocPage | null {
  const st = x.stage.get(stageId); if (!st) return null;
  const reqs = d.dutyReqs.filter((r) => r.stage_id === stageId);
  const groups: { key: string; title: string; time: TDutyReq; reqs: TDutyReq[] }[] = [];
  for (const r of reqs) {
    const key = `${r.period_id}|${r.group}`;
    let g = groups.find((y) => y.key === key);
    if (!g) groups.push(g = { key, title: r.group && !r.period_name.includes(r.group) ? `${r.period_name} (${r.group})` : r.period_name, time: r, reqs: [] });
    g.reqs.push(r);
  }
  const sheet = d.dutySheets.find((s) => s.stage_id === stageId);
  const total = d.duties.filter((y) => x.req.get(y.duty_requirement_id)?.stage_id === stageId).length;
  const r1: DocValue[] = [{ t: "اليوم", k: "head", rs: 2 }];
  for (const g of groups) r1.push({ t: g.title, s: span(g.time.start, g.time.end), k: "head", cs: g.reqs.length }, ...Array(g.reqs.length - 1).fill(null));
  const r2: DocValue[] = [null, ...groups.flatMap((g) => g.reqs.map((r): DocCell => ({ t: r.location, k: "total" })))];
  const rows: DocValue[][] = [r1, r2, ...st.days.map((day): DocValue[] => [{ t: WEEKDAYS[day], k: "day" },
    ...groups.flatMap((g) => g.reqs.map((r): DocValue => {
      if (!r.weekdays.includes(day)) return { k: "off" };
      const who = d.duties.filter((y) => y.duty_requirement_id === r.id && y.weekday === day).map((y) => x.tch.get(y.teacher_id)?.short ?? "");
      const short = r.needed - who.length;
      return { t: who.join("\n"), g: short > 0 ? `ناقص ${short}` : undefined, k: short > 0 ? "warn" : "plain" };
    }))])];
  const blocks: DocBlock[] = [{ type: "grid", rows, header_rows: 2, col_widths: [1.1, ...groups.flatMap((g) => g.reqs.map(() => 1))], row_mm: 16 }];
  if (sheet?.supervisors) blocks.push({ type: "list", title: "الإشراف", items: sheet.supervisors.split(/\n+/).map((s) => s.trim()).filter(Boolean) });
  if (sheet?.instructions.length) blocks.push({ type: "list", title: "تعليمات المناوبة", items: sheet.instructions, ordered: true });
  return { title: sheet?.title ?? "جدول المناوبات", sheet: `مناوبات ${st.name}`, pill: st.name, meta: [["عدد المناوبات الأسبوعية", total]], blocks };
}

function timingPage(d: TimetableData): DocPage {
  return { title: "التوقيت الزمني للحصص", sheet: "التوقيت", pill: d.stages.map((s) => s.name).join(" · "),
    blocks: d.stages.map((st): DocBlock => ({ type: "grid", title: st.name, header_rows: 1, col_widths: [2, 1, 1, 1], rows: [
      ["الفترة", "من", "إلى", "المدة"].map((t): DocCell => ({ t, k: "head" })),
      ...st.periods.map((p): DocValue[] => {
        const k = p.kind === "lesson" ? "plain" : "gap";
        return [{ t: p.label ?? (p.kind === "lesson" ? `الحصة ${p.period_no}` : GAP_LABEL[p.kind]), k, b: true },
          { t: fmtTime(p.start), k }, { t: fmtTime(p.end), k }, { t: `${toMin(p.end) - toMin(p.start)} د`, k }];
      }),
    ] })) };
}

/** عناصر نوع العرض (مثل viewItems في الأوراق) */
export function viewIds(d: TimetableData, view: TimetableView, stageId?: string): string[] {
  switch (view) {
    case "class": return d.classes.filter((c) => !stageId || c.stage_id === stageId).map((c) => c.id);
    case "teacher": return d.teachers.filter((t) => !stageId || t.stage_ids.includes(stageId))
      .filter((t) => d.entries.some((e) => e.teacher_id === t.id) || d.duties.some((y) => y.teacher_id === t.id) || t.stage_ids.length).map((t) => t.id);
    case "room": return d.rooms.filter((r) => d.entries.some((e) => e.room_id === r.id)).map((r) => r.id);
    case "timing": return ["all"];
    default: return d.stages.filter((s) => !stageId || s.id === stageId).map((s) => s.id);
  }
}

export function timetablePages(d: TimetableData, view: TimetableView, ids: string[]): DocPage[] {
  const x = ix(d);
  const one = (id: string): DocPage | null => {
    switch (view) {
      case "class": return classPage(d, x, id);
      case "teacher": return teacherPage(d, x, id);
      case "room": return roomPage(d, x, id);
      case "stage-classes": return generalClassesPage(d, x, id);
      case "stage-teachers": return generalTeachersPage(d, x, id);
      case "duty": return dutyPage(d, x, id);
      case "timing": return timingPage(d);
    }
  };
  return ids.map(one).filter((p): p is DocPage => !!p);
}
