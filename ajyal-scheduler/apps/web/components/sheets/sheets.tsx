/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from "react";
import type { Period, TDutyReq, TEntry, TStage, TimetableData } from "@/lib/timetable";
import { WEEKDAYS, fmtTime } from "@/lib/utils";
import { SubjectIcon } from "./subject-icon";

/* أوراق الجداول بهوية الشعار. مكونات عرض فقط (بلا حالة) لتعمل في الصفحة والطباعة. */

const GAP_LABEL: Record<string, string> = { break: "الفسحة", prayer: "الصلاة", assembly: "الطابور" };
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
/** كلمة طويلة لا تتسع للخانة الضيقة في الجدول العام فتُصغَّر قليلًا */
const longWord = (n = "") => n.split(/\s+/).some((w) => w.length > 8);
const cvar = (c?: string | null) => ({ "--c": c || undefined }) as CSSProperties;

export type Ix = ReturnType<typeof index>;
/** فهارس سريعة على بيانات الإصدار */
export function index(d: TimetableData) {
  const by = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
  return {
    d, stage: by(d.stages), cls: by(d.classes), tch: by(d.teachers), sub: by(d.subjects), room: by(d.rooms),
    req: by(d.dutyReqs),
    stageOfClass: (id: string) => d.classes.find((c) => c.id === id)?.stage_id,
  };
}

/* ---------------------------------------------------------------- الإطار */
/** زاوية من مثلث الشعار: ثلاثة أشرطة متوازية (كحلي، أصفر، برتقالي) */
function Mark({ bl }: { bl?: boolean }) {
  return (
    <svg className={`sheet-mark${bl ? " bl" : ""}`} viewBox="0 0 100 100" aria-hidden>
      <path d="M100 0 L100 62 L38 0 Z" fill="#0f1a4a" />
      <path d="M100 70 L100 82 L18 0 L30 0 Z" fill="#f2d500" />
      <path d="M100 90 L100 100 L0 0 L10 0 Z" fill="#e8400c" />
    </svg>
  );
}
const Tm = ({ a, b }: { a?: string; b?: string }) => <span dir="ltr" className="tabular">{fmtTime(a)} – {fmtTime(b)}</span>;

export function SheetFrame({ d, title, accent, pill, meta, children, compact }: {
  d: TimetableData; title: string; accent?: string; pill?: string; meta?: [string, ReactNode][]; children: ReactNode; compact?: boolean;
}) {
  const b = d.branding;
  const draft = d.version.status !== "approved";
  return (
    <section className="sheet" data-sheet>
      <Mark /><Mark bl />
      <header className="sheet-head">
        <div className="sheet-org">
          <img src={b.logo} alt="" />
          <div>
            <b>{b.school_name}</b>
            {b.stage_line ? <span>{b.stage_line}</span> : null}
            {b.ministry_line ? <span>{b.ministry_line}</span> : null}
          </div>
        </div>
        <div className="sheet-title">
          <h1>{title}{accent ? <> <em>{accent}</em></> : null}</h1>
          {pill ? <div className="sheet-pill"><span className="tri" />{pill}</div> : null}
        </div>
        <div className="sheet-logos">{b.header_logos.map((u) => <img key={u} src={u} alt="" />)}</div>
      </header>
      <div className="sheet-stripe"><i /><i /><i /><i /></div>
      {!compact ? (
        <div className="sheet-meta">
          {b.year_name ? <span>العام الدراسي: <b>{b.year_name}</b></span> : null}
          <span>الإصدار: <b>{d.version.name}</b>{draft ? " (مسودة غير معتمدة)" : ""}</span>
          {meta?.map(([k, v]) => <span key={k}>{k}: <b>{v}</b></span>)}
        </div>
      ) : null}
      {children}
      <footer className="sheet-foot">
        <div className="info">
          <span>طُبع في {new Date().toLocaleDateString("ar-SA-u-nu-latn-ca-gregory", { dateStyle: "medium" })}</span>
          <span>{d.version.name} · جدول أجيال المواهب</span>
        </div>
        <div className="slogan">{b.footer_slogan ? <><i /><span>{b.footer_slogan}</span><i /></> : null}</div>
        <div className="sign">
          <span>{b.principal_title ?? "مدير المدرسة"}</span>
          <b>{b.principal_name ?? ""}</b>
        </div>
      </footer>
      <div className="sheet-stripe"><i /><i /><i /><i /></div>
    </section>
  );
}

/* ------------------------------------------------- الشبكة الأسبوعية لمرحلة */
type Cols = Period[];
function weekCols(st: TStage): Cols {
  return st.periods.filter((p) => p.kind === "lesson" || p.kind === "break" || p.kind === "prayer");
}

type CellRender = (e: TEntry) => ReactNode;
export function WeekGrid({ st, entries, render, gapCell, offDays, dutiesFor }: {
  st: TStage; entries: TEntry[]; render: CellRender; gapCell?: (day: number, p: Period) => ReactNode;
  offDays?: Set<number>; dutiesFor?: (day: number, p: Period) => ReactNode;
}) {
  const cols = weekCols(st);
  const at = new Map<string, TEntry[]>();
  for (const e of entries) at.set(`${e.weekday}-${e.period_no}`, [...(at.get(`${e.weekday}-${e.period_no}`) ?? []), e]);
  const gapHasDay = new Set(cols.filter((p) => p.kind !== "lesson" && st.days.some((d) => dutiesFor?.(d, p))).map((p) => p.seq));

  return (
    <table className="tt">
      <thead>
        <tr>
          <th className="corner day">اليوم</th>
          {cols.map((p) => p.kind === "lesson"
            ? <th key={p.seq}>{p.label?.replace("الحصة ", "") ?? `الحصة ${p.period_no}`}<small><Tm a={p.start} b={p.end} /></small></th>
            : <th key={p.seq} className={`gap ${p.kind}${gapHasDay.has(p.seq) ? " wide" : ""}`}><span className="vt">{GAP_LABEL[p.kind]}</span></th>)}
        </tr>
      </thead>
      <tbody>
        {st.days.map((day, di) => {
          const row: ReactNode[] = [];
          for (let i = 0; i < cols.length; i++) {
            const p = cols[i];
            if (p.kind !== "lesson") {
              if (gapHasDay.has(p.seq)) row.push(<td key={p.seq} className={`gap ${p.kind}`}>{dutiesFor?.(day, p) ?? gapCell?.(day, p)}</td>);
              else if (di === 0) row.push(<td key={p.seq} className={`gap ${p.kind}`} rowSpan={st.days.length}><span className="vt">{p.label ?? GAP_LABEL[p.kind]}</span></td>);
              continue;
            }
            const es = at.get(`${day}-${p.period_no}`) ?? [];
            const nx = cols[i + 1];
            const blk = es.length === 1 && es[0].block_id && nx?.kind === "lesson"
              && (at.get(`${day}-${nx.period_no}`) ?? []).some((x) => x.block_id === es[0].block_id);
            row.push(
              <td key={p.seq} colSpan={blk ? 2 : 1} className={!es.length && offDays?.has(day) ? "off" : undefined}>
                {es.map((e) => <div key={e.id}>{render(e)}</div>)}
              </td>,
            );
            if (blk) i++;
          }
          return <tr key={day}><th className="day">{WEEKDAYS[day]}</th>{row}</tr>;
        })}
      </tbody>
    </table>
  );
}

function Cell({ color, title, sub, tag, extra, dbl, ovr, icon }: { icon?: ReactNode; color?: string | null; title: ReactNode; sub?: ReactNode; tag?: string | null; extra?: ReactNode; dbl?: boolean; ovr?: boolean }) {
  return (
    <div className={`c${dbl ? " dbl" : ""}${ovr ? " ovr" : ""}`} style={cvar(color)}>
      <b>{icon}{title}</b>{sub ? <span>{sub}</span> : null}{tag ? <i>{tag}</i> : null}{extra}
    </div>
  );
}

/* ------------------------------------------------------------ جدول الفصل */
export function ClassSheet({ ix, classId }: { ix: Ix; classId: string }) {
  const { d } = ix;
  const c = ix.cls.get(classId); if (!c) return null;
  const st = ix.stage.get(c.stage_id)!;
  const es = d.entries.filter((e) => e.classroom_id === classId);
  const home = c.homeroom_teacher_id ? ix.tch.get(c.homeroom_teacher_id) : null;
  const notes = (c.print_notes ?? "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
  return (
    <SheetFrame d={d} title="جدول الفصل" accent={c.name} pill={st.name}
      meta={[["عدد الحصص", es.length], ...(home ? [["رائد الفصل", home.name] as [string, ReactNode]] : [])]}>
      <WeekGrid st={st} entries={es} render={(e) => {
        const s = ix.sub.get(e.subject_id); const t = e.teacher_id ? ix.tch.get(e.teacher_id) : null; const r = e.room_id ? ix.room.get(e.room_id) : null;
        return <Cell icon={<SubjectIcon name={s?.name} code={s?.code} color={s?.color} />} color={s?.color} title={s?.name} sub={t?.short} tag={s?.tag} dbl={!!e.block_id} ovr={e.is_override}
          extra={r ? <span className="rm">{r.name}</span> : null} />;
      }} />
      {notes.length ? <div className="sheet-notes">{notes.map((n) => <span key={n}>{n}</span>)}</div> : null}
    </SheetFrame>
  );
}

/* ----------------------------------------------------------- جدول المعلم */
function dutyOverlaps(r: TDutyReq, p: Period) {
  return toMin(r.start) < toMin(p.end) && toMin(p.start) < toMin(r.end);
}
export function TeacherSheet({ ix, teacherId }: { ix: Ix; teacherId: string }) {
  const { d } = ix;
  const t = ix.tch.get(teacherId); if (!t) return null;
  const es = d.entries.filter((e) => e.teacher_id === teacherId);
  const ds = d.duties.filter((x) => x.teacher_id === teacherId);
  const stageIds = [...new Set([...t.stage_ids, ...es.map((e) => ix.stageOfClass(e.classroom_id)!), ...ds.map((x) => ix.req.get(x.duty_requirement_id)?.stage_id).filter(Boolean) as string[]])];
  const stages = d.stages.filter((s) => stageIds.includes(s.id));
  const off = new Set([0, 1, 2, 3, 4].filter((w) => t.workdays.length && !t.workdays.includes(w)));
  const shared = stages.length > 1;
  const subjects = [...new Set(es.map((e) => ix.sub.get(e.subject_id)?.name))].filter(Boolean).join("، ");
  return (
    <SheetFrame d={d} title="جدول المعلم" accent={t.name} pill={shared ? `مشترك: ${stages.map((s) => s.name).join(" + ")}` : stages[0]?.name}
      meta={[["الحصص", es.length], ["المناوبات", ds.length], ...(subjects ? [["المواد", subjects] as [string, ReactNode]] : [])]}>
      {stages.map((st) => {
        const mine = es.filter((e) => ix.stageOfClass(e.classroom_id) === st.id);
        return (
          <div key={st.id} style={{ display: "grid", gap: "2mm" }}>
            {shared ? <h2 className="sheet-sub">{st.name} — {mine.length} حصة</h2> : null}
            <WeekGrid st={st} entries={mine} offDays={off}
              render={(e) => {
                const s = ix.sub.get(e.subject_id); const r = e.room_id ? ix.room.get(e.room_id) : null;
                return <Cell color={s?.color} title={ix.cls.get(e.classroom_id)?.name} sub={s?.name} dbl={!!e.block_id} ovr={e.is_override}
                  extra={r ? <span className="rm">{r.name}</span> : null} />;
              }}
              dutiesFor={(day, p) => {
                const here = ds.filter((x) => { const r = ix.req.get(x.duty_requirement_id); return r && x.weekday === day && r.stage_id === st.id && dutyOverlaps(r, p); });
                return here.length ? here.map((x) => <div key={x.id} className="c duty"><b>مناوبة</b><span>{ix.req.get(x.duty_requirement_id)?.location}</span></div>) : null;
              }} />
          </div>
        );
      })}
      <DutyStrip ix={ix} duties={ds} />
    </SheetFrame>
  );
}

function DutyStrip({ ix, duties }: { ix: Ix; duties: TimetableData["duties"] }) {
  if (!duties.length) return null;
  const rows = [...duties].sort((a, b) => a.weekday - b.weekday || (ix.req.get(a.duty_requirement_id)?.start ?? "").localeCompare(ix.req.get(b.duty_requirement_id)?.start ?? ""));
  return (
    <div className="sheet-box">
      <h3>المناوبات الأسبوعية</h3>
      <div className="sheet-notes">
        {rows.map((x) => {
          const r = ix.req.get(x.duty_requirement_id);
          return <span key={x.id}><b>{WEEKDAYS[x.weekday]}</b> · {r?.period_name}{r?.group ? ` (${r.group})` : ""} · {r?.location} · <Tm a={r?.start} b={r?.end} /></span>;
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- جدول الغرفة */
export function RoomSheet({ ix, roomId }: { ix: Ix; roomId: string }) {
  const { d } = ix;
  const r = ix.room.get(roomId); if (!r) return null;
  const es = d.entries.filter((e) => e.room_id === roomId);
  const stages = d.stages.filter((s) => es.some((e) => ix.stageOfClass(e.classroom_id) === s.id));
  return (
    <SheetFrame d={d} title="جدول" accent={r.name} pill="غرفة / مرفق" meta={[["عدد الحصص", es.length]]}>
      {stages.length ? stages.map((st) => (
        <div key={st.id} style={{ display: "grid", gap: "2mm" }}>
          <h2 className="sheet-sub">{st.name}</h2>
          <WeekGrid st={st} entries={es.filter((e) => ix.stageOfClass(e.classroom_id) === st.id)} render={(e) => {
            const s = ix.sub.get(e.subject_id); const t = e.teacher_id ? ix.tch.get(e.teacher_id) : null;
            return <Cell icon={<SubjectIcon name={s?.name} code={s?.code} color={s?.color} />} color={s?.color} title={ix.cls.get(e.classroom_id)?.name} sub={`${s?.name ?? ""} · ${t?.short ?? ""}`} dbl={!!e.block_id} />;
          }} />
        </div>
      )) : <p className="sheet-sub">لا توجد حصص في هذه الغرفة.</p>}
    </SheetFrame>
  );
}

/* ---------------------------------------------- الجدول العام (فصول/معلمون) */
function DenseHead({ st, total }: { st: TStage; total?: boolean }) {
  const lessons = st.periods.filter((p) => p.kind === "lesson");
  return (
    <thead>
      <tr>
        <th className="corner day day-sm" rowSpan={2}>{total ? "المعلم" : "الفصل"}</th>
        {st.days.map((d) => <th key={d} colSpan={lessons.length} className="dstart">{WEEKDAYS[d]}</th>)}
        {total ? <th className="tot" rowSpan={2}>النصاب</th> : null}
      </tr>
      <tr>{st.days.flatMap((d) => lessons.map((p, i) => <th key={`${d}-${p.seq}`} className={i === 0 ? "dstart" : undefined}>{p.period_no}</th>))}</tr>
    </thead>
  );
}

export function GeneralClassesSheet({ ix, stageId }: { ix: Ix; stageId: string }) {
  const { d } = ix;
  const st = ix.stage.get(stageId); if (!st) return null;
  const lessons = st.periods.filter((p) => p.kind === "lesson");
  const classes = d.classes.filter((c) => c.stage_id === stageId);
  const at = new Map(d.entries.map((e) => [`${e.classroom_id}-${e.weekday}-${e.period_no}`, e]));
  return (
    <SheetFrame d={d} title="الجدول العام للفصول" pill={st.name} meta={[["عدد الفصول", classes.length]]}>
      <table className="tt dense">
        <DenseHead st={st} />
        <tbody>
          {classes.map((c) => (
            <tr key={c.id}>
              <th className="day day-sm">{c.name}</th>
              {st.days.flatMap((day) => lessons.map((p, i) => {
                const e = at.get(`${c.id}-${day}-${p.period_no}`);
                const s = e ? ix.sub.get(e.subject_id) : null; const t = e?.teacher_id ? ix.tch.get(e.teacher_id) : null;
                return <td key={`${day}-${p.seq}`} className={i === 0 ? "dstart" : undefined}>
                  {e ? <div className={`mini${longWord(s?.name) ? " long" : ""}`} style={cvar(s?.color)} title={`${s?.name} — ${t?.name ?? ""}`}><b dir="auto" lang={/^[A-Za-z]/.test(s?.name ?? "") ? "en" : undefined}><SubjectIcon name={s?.name} code={s?.code} color={s?.color} size={8} />{s?.name}</b><span>{t?.short}</span></div> : null}
                </td>;
              }))}
            </tr>
          ))}
        </tbody>
      </table>
    </SheetFrame>
  );
}

export function GeneralTeachersSheet({ ix, stageId }: { ix: Ix; stageId: string }) {
  const { d } = ix;
  const st = ix.stage.get(stageId); if (!st) return null;
  const lessons = st.periods.filter((p) => p.kind === "lesson");
  const es = d.entries.filter((e) => ix.stageOfClass(e.classroom_id) === stageId && e.teacher_id);
  const teachers = d.teachers.filter((t) => t.stage_ids.includes(stageId) || es.some((e) => e.teacher_id === t.id));
  const at = new Map(es.map((e) => [`${e.teacher_id}-${e.weekday}-${e.period_no}`, e]));
  return (
    <SheetFrame d={d} title="الجدول العام للمعلمين" pill={st.name} meta={[["عدد المعلمين", teachers.length], ["◆", "معلم مشترك بين المراحل"]]}>
      <table className="tt dense">
        <DenseHead st={st} total />
        <tbody>
          {teachers.map((t) => {
            const n = es.filter((e) => e.teacher_id === t.id).length;
            return (
              <tr key={t.id}>
                <th className="day day-sm tname">{t.name}{t.stage_ids.length > 1 ? " ◆" : ""}</th>
                {st.days.flatMap((day) => lessons.map((p, i) => {
                  const e = at.get(`${t.id}-${day}-${p.period_no}`);
                  const s = e ? ix.sub.get(e.subject_id) : null;
                  return <td key={`${day}-${p.seq}`} className={i === 0 ? "dstart" : undefined}>
                    {e ? <div className="mini" style={cvar(s?.color)} title={s?.name}><b dir="auto">{ix.cls.get(e.classroom_id)?.name}</b></div> : null}
                  </td>;
                }))}
                <td className="tot">{n}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </SheetFrame>
  );
}

/* --------------------------------------------------------- جدول المناوبات */
export function DutySheet({ ix, stageId }: { ix: Ix; stageId: string }) {
  const { d } = ix;
  const st = ix.stage.get(stageId); if (!st) return null;
  const reqs = d.dutyReqs.filter((r) => r.stage_id === stageId);
  const groups: { key: string; title: string; time: TDutyReq; reqs: TDutyReq[] }[] = [];
  for (const r of reqs) {
    const key = `${r.period_id}|${r.group}`;
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push(g = { key, title: r.group && !r.period_name.includes(r.group) ? `${r.period_name} (${r.group})` : r.period_name, time: r, reqs: [] });
    g.reqs.push(r);
  }
  const sheet = d.dutySheets.find((s) => s.stage_id === stageId);
  const total = d.duties.filter((x) => ix.req.get(x.duty_requirement_id)?.stage_id === stageId).length;
  return (
    <SheetFrame d={d} title={sheet?.title ?? "جدول المناوبات"} pill={st.name} meta={[["عدد المناوبات الأسبوعية", total]]}>
      <table className="tt duty">
        <thead>
          <tr>
            <th className="corner day" rowSpan={2}>اليوم</th>
            {groups.map((g, i) => <th key={g.key} colSpan={g.reqs.length} className={`g${i % 4}`}>{g.title}<small><Tm a={g.time.start} b={g.time.end} /></small></th>)}
          </tr>
          <tr>{groups.flatMap((g) => g.reqs.map((r) => <th key={r.id}>{r.location}</th>))}</tr>
        </thead>
        <tbody>
          {st.days.map((day) => (
            <tr key={day}>
              <th className="day">{WEEKDAYS[day]}</th>
              {groups.flatMap((g) => g.reqs.map((r) => {
                if (!r.weekdays.includes(day)) return <td key={r.id} className="off" />;
                const who = d.duties.filter((x) => x.duty_requirement_id === r.id && x.weekday === day);
                return (
                  <td key={r.id}>
                    <div className="who">
                      {who.map((x) => <span key={x.id} className={x.is_override ? "ovr" : undefined}>{ix.tch.get(x.teacher_id)?.short}</span>)}
                      {who.length < r.needed ? <em className="need">ناقص {r.needed - who.length}</em> : null}
                    </div>
                  </td>
                );
              }))}
            </tr>
          ))}
        </tbody>
      </table>
      {sheet ? (
        <div className="sheet-boxes">
          <div className="sheet-box"><h3>الإشراف</h3><div style={{ fontSize: 11, whiteSpace: "pre-line" }}>{sheet.supervisors || "—"}</div></div>
          <div className="sheet-box"><h3>تعليمات المناوبة</h3><ol>{sheet.instructions.map((s, i) => <li key={i}>{s}</li>)}</ol></div>
        </div>
      ) : null}
    </SheetFrame>
  );
}

/* --------------------------------------------------------- التوقيت الزمني */
export function TimingSheet({ ix }: { ix: Ix }) {
  const { d } = ix;
  return (
    <SheetFrame d={d} title="التوقيت الزمني للحصص" pill={d.stages.map((s) => s.name).join(" · ")}>
      <div className="timing">
        {d.stages.map((st) => (
          <div key={st.id}>
            <h2 className="sheet-sub">{st.name}</h2>
            <table className="tt">
              <thead><tr><th>الفترة</th><th>من</th><th>إلى</th><th>المدة</th></tr></thead>
              <tbody>
                {st.periods.map((p) => (
                  <tr key={p.seq} className={`k-${p.kind}`}>
                    <td style={{ fontWeight: 700, color: "var(--s-navy)" }}>{p.label ?? (p.kind === "lesson" ? `الحصة ${p.period_no}` : GAP_LABEL[p.kind])}</td>
                    <td>{fmtTime(p.start)}</td><td>{fmtTime(p.end)}</td><td>{toMin(p.end) - toMin(p.start)} د</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </SheetFrame>
  );
}

/* --------------------------------------------------- تجميع حسب نوع العرض */
export type ViewKind = "class" | "teacher" | "room" | "stage-classes" | "stage-teachers" | "duty" | "timing";
export const VIEW_LABELS: Record<ViewKind, string> = {
  class: "جدول الفصل", teacher: "جدول المعلم", room: "جدول الغرفة", "stage-classes": "العام للفصول",
  "stage-teachers": "العام للمعلمين", duty: "المناوبات", timing: "التوقيت الزمني",
};

/** قائمة العناصر المتاحة لكل نوع عرض (للاختيار والتنقل والطباعة الجماعية) */
export function viewItems(d: TimetableData, view: ViewKind, stageId?: string): { id: string; label: string; group?: string }[] {
  const stName = (id: string) => d.stages.find((s) => s.id === id)?.name;
  switch (view) {
    case "class": return d.classes.filter((c) => !stageId || c.stage_id === stageId).map((c) => ({ id: c.id, label: c.name, group: stName(c.stage_id) }));
    case "teacher": return d.teachers.filter((t) => !stageId || t.stage_ids.includes(stageId))
      .filter((t) => d.entries.some((e) => e.teacher_id === t.id) || d.duties.some((x) => x.teacher_id === t.id) || t.stage_ids.length)
      .map((t) => ({ id: t.id, label: t.name, group: t.stage_ids.length > 1 ? "مشترك" : stName(t.stage_ids[0] ?? "") }));
    case "room": return d.rooms.filter((r) => d.entries.some((e) => e.room_id === r.id)).map((r) => ({ id: r.id, label: r.name }));
    case "timing": return [{ id: "all", label: "كل المراحل" }];
    default: return d.stages.filter((s) => !stageId || s.id === stageId).map((s) => ({ id: s.id, label: s.name }));
  }
}

export function Sheet({ ix, view, id }: { ix: Ix; view: ViewKind; id: string }) {
  switch (view) {
    case "class": return <ClassSheet ix={ix} classId={id} />;
    case "teacher": return <TeacherSheet ix={ix} teacherId={id} />;
    case "room": return <RoomSheet ix={ix} roomId={id} />;
    case "stage-classes": return <GeneralClassesSheet ix={ix} stageId={id} />;
    case "stage-teachers": return <GeneralTeachersSheet ix={ix} stageId={id} />;
    case "duty": return <DutySheet ix={ix} stageId={id} />;
    case "timing": return <TimingSheet ix={ix} />;
  }
}
