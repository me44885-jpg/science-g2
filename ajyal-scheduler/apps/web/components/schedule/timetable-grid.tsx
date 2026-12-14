import { WEEKDAYS, fmtTime } from "@/lib/utils";

export type GridSlot = { weekday: number; period_no: number; start_time: string; end_time: string };
export type GridCell = { weekday: number; period_no: number; title: string; subtitle?: string; color?: string | null; tag?: string; block?: boolean };

/** شبكة أسبوعية: الأيام صفوف والحصص أعمدة (كنماذج المدرسة) */
export function TimetableGrid({ slots, cells, days }: { slots: GridSlot[]; cells: GridCell[]; days: number[] }) {
  const periods = [...new Set(slots.map((s) => s.period_no))].sort((a, b) => a - b);
  const time = (d: number, p: number) => slots.find((s) => s.weekday === d && s.period_no === p) ?? slots.find((s) => s.period_no === p);
  const at = new Map<string, GridCell[]>();
  for (const c of cells) {
    const k = `${c.weekday}-${c.period_no}`;
    at.set(k, [...(at.get(k) ?? []), c]);
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-center text-xs">
        <thead>
          <tr>
            <th className="border bg-navy p-2 text-white">اليوم</th>
            {periods.map((p) => {
              const t = time(days[0], p);
              return <th key={p} className="border bg-navy p-2 font-medium text-white">الحصة {p}<div className="text-[10px] font-normal opacity-80">{t ? <>{fmtTime(t.start_time)} – {fmtTime(t.end_time)}</> : ""}</div></th>;
            })}
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d}>
              <th className="border bg-muted p-2 font-semibold">{WEEKDAYS[d]}</th>
              {periods.map((p) => {
                const cs = at.get(`${d}-${p}`) ?? [];
                return (
                  <td key={p} className="h-14 border p-1 align-middle">
                    {cs.map((c, i) => (
                      <div key={i} className="rounded-md px-1 py-1" style={{ background: c.color ? `${c.color}26` : undefined, borderInlineStart: c.color ? `3px solid ${c.color}` : undefined }}>
                        <div className="font-semibold">{c.title}{c.block ? <span className="ms-1 text-[10px] text-muted-foreground">⟷</span> : null}</div>
                        {c.subtitle ? <div className="text-[10px] text-muted-foreground">{c.subtitle}</div> : null}
                        {c.tag ? <div className="text-[10px] text-primary">{c.tag}</div> : null}
                      </div>
                    ))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
