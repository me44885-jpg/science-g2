import "server-only";
import { engineFetch, loadEngineTables } from "@/lib/engine";
import { createClient } from "@/lib/supabase/server";
import type { TimetableData } from "@/lib/timetable";
import { WEEKDAYS, fmtTime } from "@/lib/utils";
import type { CellKind, DocCell, DocPage, DocValue } from "./doc";

/* تقارير التحليل لإصدار: الأنصبة، الحصص الأخيرة، العدالة، التعارضات، غير المسند.
   كلها تُبنى من بيانات الإصدار نفسه، فتصلح للجدول المعتمد والمسودة بعد التعديل اليدوي. */

export const REPORTS = {
  loads: "تقرير أنصبة المعلمين",
  last: "تقرير الحصص الأخيرة",
  fairness: "تقرير العدالة الأسبوعية",
  conflicts: "تقرير التعارضات",
  unassigned: "تقرير الحصص غير المسندة",
} as const;
export type ReportKind = keyof typeof REPORTS;

const H = (t: string, extra: Partial<DocCell> = {}): DocCell => ({ t, k: "head", ...extra });
const N = (n: number | string, k: CellKind = "plain", b = false): DocCell => ({ t: String(n), k, b });
const TEAL = "#00876d", NAVY = "#0f1a4a", ORANGE = "#e8400c", RED = "#dc2626", GREEN = "#16a34a";

function stagesOf(d: TimetableData, stageId?: string) {
  return d.stages.filter((s) => !stageId || s.id === stageId);
}
function entriesIn(d: TimetableData, stageIds: Set<string>) {
  const stageOf = new Map(d.classes.map((c) => [c.id, c.stage_id]));
  return d.entries.filter((e) => stageIds.has(stageOf.get(e.classroom_id) ?? ""));
}

/* ------------------------------------------------------------------ الأنصبة */
async function loadsReport(d: TimetableData, stageId?: string): Promise<DocPage[]> {
  const sb = await createClient();
  const { data: rows } = await sb.from("teachers")
    .select("id, full_name, specialization, weekly_load_target, weekly_load_max, daily_max, allow_overload, max_duties_per_week, can_do_duty");
  const info = new Map((rows ?? []).map((r) => [r.id, r]));
  const stages = stagesOf(d, stageId);
  const ids = new Set(stages.map((s) => s.id));
  const stageOf = new Map(d.classes.map((c) => [c.id, c.stage_id]));
  const reqStage = new Map(d.dutyReqs.map((r) => [r.id, r.stage_id]));
  // المعلم المشترك: نصابه الإجمالي عبر المراحل كلها حتى لو اختيرت مرحلة واحدة
  const teachers = d.teachers.filter((t) => t.stage_ids.some((s) => ids.has(s)) || d.entries.some((e) => e.teacher_id === t.id && ids.has(stageOf.get(e.classroom_id) ?? "")));
  const allStages = d.stages;
  let over = 0, under = 0, exact = 0, sumTarget = 0, sumAssigned = 0;
  const body = teachers.map((t): DocValue[] => {
    const r = info.get(t.id);
    const per = allStages.map((s) => d.entries.filter((e) => e.teacher_id === t.id && stageOf.get(e.classroom_id) === s.id).length);
    const total = per.reduce((a, b) => a + b, 0);
    const duties = d.duties.filter((x) => x.teacher_id === t.id).length;
    const target = r?.weekly_load_target ?? 0;
    const max = r?.weekly_load_max ?? target;
    const diff = target - total;
    sumTarget += target; sumAssigned += total;
    const k: CellKind = total > max ? "warn" : diff === 0 ? "ok" : diff > 0 ? "muted" : "plain";
    if (total > max) over++; else if (diff > 0) under++; else exact++;
    void reqStage;
    return [{ t: `${t.name}${t.stage_ids.length > 1 ? " ◆" : ""}`, k: "day" }, r?.specialization ?? "",
      ...per.map((n) => N(n || "")), N(total, "total", true), N(target), N(max),
      N(diff > 0 ? diff : "", diff > 0 ? "muted" : "plain"), N(total > target ? total - target : "", total > max ? "warn" : "plain"),
      N(duties), { t: total > max ? (r?.allow_overload ? "زيادة معتمدة" : "يتجاوز الحد") : diff > 0 ? "أقل من النصاب" : "مكتمل", k }];
  });
  return [{
    title: REPORTS.loads, sheet: "الأنصبة", pill: stages.map((s) => s.name).join(" + "),
    meta: [["عدد المعلمين", teachers.length], ["◆", "معلم مشترك: نصابه محسوب عبر كل المراحل"]],
    blocks: [
      { type: "stats", items: [["المعلمون", teachers.length, NAVY], ["الحصص المسندة", sumAssigned, TEAL], ["النصاب المستهدف", sumTarget, NAVY],
        ["مكتمل النصاب", exact, GREEN], ["أقل من النصاب", under, ORANGE], ["يتجاوز الحد", over, RED]] },
      { type: "grid", header_rows: 1, dense: teachers.length > 30, col_widths: [3, 2, ...allStages.map(() => 1), 1, 1, 1, 1, 1, 1, 1.8], rows: [
        [H("المعلم"), H("التخصص"), ...allStages.map((s) => H(s.name)), H("الإجمالي"), H("المستهدف"), H("الحد الأعلى"),
          H("المتبقي"), H("الزائد"), H("المناوبات"), H("الحالة")],
        ...body,
      ] },
    ],
  }];
}

/* ------------------------------------------------------------ الحصص الأخيرة */
function lastReport(d: TimetableData, stageId?: string): DocPage[] {
  const stages = stagesOf(d, stageId);
  const ids = new Set(stages.map((s) => s.id));
  const stageOf = new Map(d.classes.map((c) => [c.id, c.stage_id]));
  const last = new Map(d.stages.map((s) => [s.id, s.lastPeriod]));
  const es = entriesIn(d, ids).filter((e) => e.teacher_id);
  const by = new Map<string, { days: number[]; total: number; lessons: number }>();
  for (const e of es) {
    const m = by.get(e.teacher_id!) ?? { days: [0, 0, 0, 0, 0], total: 0, lessons: 0 };
    m.lessons++;
    if (e.period_no === last.get(stageOf.get(e.classroom_id) ?? "")) { m.days[e.weekday]++; m.total++; }
    by.set(e.teacher_id!, m);
  }
  const tName = new Map(d.teachers.map((t) => [t.id, t]));
  const list = [...by.entries()].map(([id, m]) => ({ id, ...m, rate: m.lessons ? (m.total / m.lessons) * 10 : 0 }))
    .sort((a, b) => b.total - a.total || b.rate - a.rate);
  const avg = list.length ? list.reduce((a, b) => a + b.total, 0) / list.length : 0;
  const totals = [0, 1, 2, 3, 4].map((w) => list.reduce((a, b) => a + b.days[w], 0));
  return [{
    title: REPORTS.last, sheet: "الحصص الأخيرة", pill: stages.map((s) => `${s.name}: الحصة ${s.lastPeriod}`).join(" · "),
    meta: [["المتوسط لكل معلم", avg.toFixed(1)]],
    blocks: [
      { type: "stats", items: [["مجموع الحصص الأخيرة", totals.reduce((a, b) => a + b, 0), NAVY], ["المتوسط", avg.toFixed(1), TEAL],
        ["الأعلى", list[0]?.total ?? 0, ORANGE], ["الأقل", list.at(-1)?.total ?? 0, GREEN]] },
      { type: "grid", header_rows: 1, dense: list.length > 30, col_widths: [3, 1, 1, 1, 1, 1, 1.1, 1.1, 1.3], rows: [
        [H("المعلم"), ...[0, 1, 2, 3, 4].map((w) => H(WEEKDAYS[w])), H("الإجمالي"), H("كل حصصه"), H("لكل 10 حصص")],
        ...list.map((m): DocValue[] => [{ t: tName.get(m.id)?.name ?? "", k: "day" }, ...m.days.map((n) => N(n || "", n > 1 ? "warn" : "plain")),
          N(m.total, m.total > avg * 1.5 && m.total > 2 ? "warn" : "total", true), N(m.lessons), N(m.rate.toFixed(1))]),
        [{ t: "المجموع", k: "head" }, ...totals.map((n) => N(n, "total", true)), N(totals.reduce((a, b) => a + b, 0), "total", true), N("", "total"), N("", "total")],
      ] },
      { type: "list", items: ["الحصة الأخيرة هي آخر حصة في توقيت المرحلة. الخانة الحمراء: أكثر من حصة أخيرة للمعلم في اليوم نفسه."] },
    ],
  }];
}

/* ----------------------------------------------------------------- العدالة */
type Metric = { teacher_id: string; lessons: number; duties: number; last: number; consecutive: number; gaps: number;
  balance: number; heavy_days: number; switches: number; score: number };
type Evaluation = { fairness: { overall: number; mean: number; stdev: number; teachers: Metric[]; totals: Record<string, number> };
  violations: { code: string; message: string }[] };

export async function evaluateVersion(d: TimetableData, yearId: string): Promise<Evaluation> {
  const tables = await loadEngineTables(yearId);
  return engineFetch<Evaluation>("/evaluate", { method: "POST", json: {
    tables,
    solution: {
      entries: d.entries.map((e) => ({ classroom_id: e.classroom_id, subject_id: e.subject_id, teacher_id: e.teacher_id,
        room_id: e.room_id, weekday: e.weekday, period_no: e.period_no, block: e.block_id })),
      duties: d.duties.map((x) => ({ duty_requirement_id: x.duty_requirement_id, teacher_id: x.teacher_id, weekday: x.weekday })),
    },
  } });
}

async function fairnessReport(d: TimetableData, yearId: string, stageId?: string): Promise<DocPage[]> {
  const ev = await evaluateVersion(d, yearId);
  const f = ev.fairness;
  const ids = new Set(stagesOf(d, stageId).map((s) => s.id));
  const tch = new Map(d.teachers.map((t) => [t.id, t]));
  const list = f.teachers.filter((m) => !stageId || tch.get(m.teacher_id)?.stage_ids.some((s) => ids.has(s)));
  const scoreKind = (s: number): CellKind => (s >= 85 ? "ok" : s >= 70 ? "plain" : "warn");
  return [{
    title: REPORTS.fairness, sheet: "العدالة", pill: stagesOf(d, stageId).map((s) => s.name).join(" + "),
    meta: [["الدرجة العامة", f.overall], ["المتوسط", f.mean], ["الانحراف المعياري", f.stdev]],
    blocks: [
      { type: "stats", items: [["درجة العدالة العامة", f.overall, TEAL], ["متوسط درجات المعلمين", f.mean, NAVY],
        ["الحصص الأخيرة", f.totals.last ?? 0, ORANGE], ["الحصص المتتالية الزائدة", f.totals.consecutive ?? 0, ORANGE],
        ["الفجوات", f.totals.gaps ?? 0, NAVY], ["التنقل بين المراحل", f.totals.switches ?? 0, NAVY]] },
      { type: "grid", header_rows: 1, dense: list.length > 30, col_widths: [3, 1.1, 1, 1, 1, 1.1, 1, 1.1, 1.1, 1.1], rows: [
        [H("المعلم"), H("الدرجة"), H("الحصص"), H("المناوبات"), H("الأخيرة"), H("المتتالية"), H("الفجوات"), H("توازن الأيام"), H("أيام ضغط"), H("تنقل")],
        ...list.map((m): DocValue[] => [{ t: tch.get(m.teacher_id)?.name ?? "", k: "day" }, N(m.score, scoreKind(m.score), true),
          N(m.lessons), N(m.duties), N(m.last), N(m.consecutive), N(m.gaps), N(m.balance), N(m.heavy_days), N(m.switches)]),
      ] },
      { type: "list", title: "طريقة الحساب", items: [
        "درجة كل معلم من 100، يُخصم منها ما يزيد فيه عن متوسط زملائه في الحصص الأخيرة والمتتالية والفجوات (لكل 10 حصص) والمناوبات.",
        "ويُخصم أيضًا لعدم توازن الحصص بين الأيام، ولأيام الضغط المرتفع، وللتنقل بين المراحل.",
        "الدرجة العامة = المتوسط − نصف الانحراف المعياري، حتى لا يخفي المتوسط ظلمًا لمعلم واحد.",
        "الخانة الخضراء 85 فأكثر، والحمراء أقل من 70.",
      ] },
    ],
  }];
}

/* --------------------------------------------------------------- التعارضات */
type Conflict = { code: string; message: string; teacher_id: string | null; classroom_id: string | null; room_id: string | null; entry_ids: string[] | null; overridden: boolean };

async function conflictsReport(d: TimetableData): Promise<DocPage[]> {
  const sb = await createClient();
  const { data } = await sb.rpc("version_conflicts", { p_version: d.version.id });
  const list = (data ?? []) as Conflict[];
  const tch = new Map(d.teachers.map((t) => [t.id, t.name]));
  const cls = new Map(d.classes.map((c) => [c.id, c.name]));
  const ent = new Map(d.entries.map((e) => [e.id, e]));
  const open = list.filter((c) => !c.overridden), ovr = list.filter((c) => c.overridden);
  const row = (c: Conflict, i: number): DocValue[] => {
    const reason = (c.entry_ids ?? []).map((id) => ent.get(id)?.override_reason).find(Boolean);
    return [N(i + 1), { t: c.message, k: c.overridden ? "muted" : "warn" }, c.teacher_id ? tch.get(c.teacher_id) ?? "" : "",
      c.classroom_id ? cls.get(c.classroom_id) ?? "" : "", { t: c.overridden ? "تجاوز معتمد" : "مفتوح", k: c.overridden ? "ok" : "warn", b: true }, reason ?? ""];
  };
  const head = [H("#"), H("التعارض"), H("المعلم"), H("الفصل"), H("الحالة"), H("سبب التجاوز")];
  const widths = [0.5, 6, 2.2, 1.4, 1.4, 3];
  return [{
    title: REPORTS.conflicts, sheet: "التعارضات",
    meta: [["التعارضات المفتوحة", open.length], ["التجاوزات المعتمدة", ovr.length]],
    blocks: [
      { type: "stats", items: [["تعارضات مفتوحة", open.length, open.length ? RED : GREEN], ["تجاوزات إدارية معتمدة", ovr.length, ORANGE],
        ["حالة الإصدار", open.length ? "لا يمكن اعتماده" : "قابل للاعتماد", open.length ? RED : GREEN]] },
      list.length
        ? { type: "grid", header_rows: 1, col_widths: widths, rows: [head, ...[...open, ...ovr].map(row)] }
        : { type: "list", items: ["لا توجد تعارضات في هذا الإصدار: لا تعارض للمعلم أو الفصل أو الغرفة أو المناوبات."] },
    ],
  }];
}

/* ------------------------------------------------------------ غير المسند */
async function unassignedReport(d: TimetableData, stageId?: string): Promise<DocPage[]> {
  const sb = await createClient();
  const stages = stagesOf(d, stageId);
  const ids = new Set(stages.map((s) => s.id));
  const classes = d.classes.filter((c) => ids.has(c.stage_id));
  const cids = classes.map((c) => c.id);
  const reqs: { classroom_id: string; subject_id: string; weekly_periods: number; teacher_id: string | null }[] = [];
  for (let i = 0; i < cids.length; i += 100) {
    const { data } = await sb.from("class_subject_requirements").select("classroom_id, subject_id, weekly_periods, teacher_id").in("classroom_id", cids.slice(i, i + 100));
    reqs.push(...(data ?? []));
  }
  const cls = new Map(d.classes.map((c) => [c.id, c.name]));
  const sub = new Map(d.subjects.map((s) => [s.id, s]));
  const tch = new Map(d.teachers.map((t) => [t.id, t.name]));
  const placed = new Map<string, number>();
  for (const e of entriesIn(d, ids)) placed.set(`${e.classroom_id}|${e.subject_id}`, (placed.get(`${e.classroom_id}|${e.subject_id}`) ?? 0) + 1);

  const missing = reqs.map((r) => ({ ...r, placed: placed.get(`${r.classroom_id}|${r.subject_id}`) ?? 0 }))
    .filter((r) => r.placed !== r.weekly_periods)
    .sort((a, b) => (cls.get(a.classroom_id) ?? "").localeCompare(cls.get(b.classroom_id) ?? "", "ar"));
  const noTeacher = entriesIn(d, ids).filter((e) => !e.teacher_id);
  const unstaffedReqs = reqs.filter((r) => !r.teacher_id && r.weekly_periods > 0);
  const dutyGaps = d.dutyReqs.filter((r) => ids.has(r.stage_id)).flatMap((r) => r.weekdays.map((w) => ({ r, w,
    n: d.duties.filter((x) => x.duty_requirement_id === r.id && x.weekday === w).length })).filter((x) => x.n < x.r.needed));
  const missingTotal = missing.reduce((a, r) => a + Math.max(0, r.weekly_periods - r.placed), 0);

  const blocks: DocPage["blocks"] = [
    { type: "stats", items: [["حصص مطلوبة لم تُوضع", missingTotal, missingTotal ? RED : GREEN], ["حصص بلا معلم", noTeacher.length, noTeacher.length ? RED : GREEN],
      ["مواد غير مسندة لمعلم في الأنصبة", unstaffedReqs.length, unstaffedReqs.length ? ORANGE : GREEN], ["مناوبات ناقصة", dutyGaps.reduce((a, x) => a + x.r.needed - x.n, 0), dutyGaps.length ? ORANGE : GREEN]] },
  ];
  blocks.push(missing.length
    ? { type: "grid", title: "المطلوب مقابل الموضوع في الجدول", header_rows: 1, col_widths: [1.5, 2.5, 2.5, 1, 1, 1], rows: [
      [H("الفصل"), H("المادة"), H("المعلم المسند"), H("المطلوب"), H("الموضوع"), H("الفرق")],
      ...missing.map((r): DocValue[] => [{ t: cls.get(r.classroom_id) ?? "", k: "day" },
        { t: sub.get(r.subject_id)?.name ?? "", c: sub.get(r.subject_id)?.color, k: "lesson" }, r.teacher_id ? tch.get(r.teacher_id) ?? "" : "—",
        N(r.weekly_periods), N(r.placed), N(r.placed - r.weekly_periods, "warn", true)]),
    ] }
    : { type: "list", title: "المطلوب مقابل الموضوع في الجدول", items: ["كل الحصص المطلوبة لكل فصل موضوعة في الجدول بعددها الصحيح."] });
  if (noTeacher.length) blocks.push({ type: "grid", title: "حصص في الجدول بلا معلم", header_rows: 1, col_widths: [1.5, 2.5, 1.2, 1], rows: [
    [H("الفصل"), H("المادة"), H("اليوم"), H("الحصة")],
    ...noTeacher.map((e): DocValue[] => [{ t: cls.get(e.classroom_id) ?? "", k: "day" }, sub.get(e.subject_id)?.name ?? "", WEEKDAYS[e.weekday], N(e.period_no)]),
  ] });
  if (unstaffedReqs.length) blocks.push({ type: "list", title: "مواد بلا معلم محدد في الأنصبة (يختاره المحرك من المؤهلين)",
    items: unstaffedReqs.map((r) => `${cls.get(r.classroom_id)}: ${sub.get(r.subject_id)?.name} (${r.weekly_periods} حصص)`) });
  if (dutyGaps.length) blocks.push({ type: "grid", title: "مناوبات ينقصها معلمون", header_rows: 1, col_widths: [2, 2.5, 1.4, 1.4, 1, 1], rows: [
    [H("الفترة"), H("الموقع"), H("اليوم"), H("الوقت"), H("المطلوب"), H("المكلّف")],
    ...dutyGaps.map((x): DocValue[] => [x.r.period_name, x.r.location, WEEKDAYS[x.w], `${fmtTime(x.r.start)} – ${fmtTime(x.r.end)}`, N(x.r.needed), N(x.n, "warn", true)]),
  ] });
  return [{ title: REPORTS.unassigned, sheet: "غير المسند", pill: stages.map((s) => s.name).join(" + "), meta: [["عدد الفصول", classes.length]], blocks }];
}

export async function reportPages(kind: ReportKind, d: TimetableData, yearId: string, stageId?: string): Promise<DocPage[]> {
  switch (kind) {
    case "loads": return loadsReport(d, stageId);
    case "last": return lastReport(d, stageId);
    case "fairness": return fairnessReport(d, yearId, stageId);
    case "conflicts": return conflictsReport(d);
    case "unassigned": return unassignedReport(d, stageId);
  }
}
