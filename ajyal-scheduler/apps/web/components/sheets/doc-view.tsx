import type { CSSProperties } from "react";
import type { TimetableData } from "@/lib/timetable";
import { asCell, type DocBlock, type DocPage } from "@/lib/reports/doc";
import { SheetFrame } from "./sheets";

/* عرض HTML لنموذج المستند (التقارير) بإطار أوراق الجداول نفسه، للعرض والطباعة المباشرة */

function Grid({ b }: { b: Extract<DocBlock, { type: "grid" }> }) {
  const hdr = b.header_rows ?? 0;
  const total = (b.col_widths ?? []).reduce((a, x) => a + x, 0);
  return (
    <table className={`tt rep${b.dense ? " dense" : ""}`}>
      {b.col_widths ? <colgroup>{b.col_widths.map((w, i) => <col key={i} style={{ width: `${(w / total) * 100}%` }} />)}</colgroup> : null}
      {[hdr ? "thead" : null, "tbody"].filter(Boolean).map((part) => {
        const rows = part === "thead" ? b.rows.slice(0, hdr) : b.rows.slice(hdr);
        const Part = part as "thead" | "tbody";
        return (
          <Part key={part}>
            {rows.map((r, ri) => (
              <tr key={ri}>
                {r.map((v, ci) => {
                  const c = asCell(v);
                  if (!c) return null;
                  const k = c.k ?? "plain";
                  const props = { colSpan: c.cs, rowSpan: c.rs, className: `k-${k}${c.b ? " bold" : ""}` };
                  const inner = k === "lesson"
                    ? <div className="c" style={{ "--c": c.c ?? undefined } as CSSProperties}><b>{c.t}</b>{c.s ? <span>{c.s}</span> : null}{c.g ? <i>{c.g}</i> : null}</div>
                    : <>{c.t}{c.g ? <i className="tag">{c.g}</i> : null}{c.s ? <small>{c.s}</small> : null}</>;
                  return k === "head" || k === "day" ? <th key={ci} {...props}>{inner}</th> : <td key={ci} {...props}>{inner}</td>;
                })}
              </tr>
            ))}
          </Part>
        );
      })}
    </table>
  );
}

function Block({ b }: { b: DocBlock }) {
  const title = b.title ? <h2 className="sheet-sub">{b.title}</h2> : null;
  switch (b.type) {
    case "grid": return <div className="rep-block">{title}<Grid b={b} /></div>;
    case "list": return (
      <div className="sheet-box">{b.title ? <h3>{b.title}</h3> : null}
        {b.ordered ? <ol>{b.items.map((x, i) => <li key={i}>{x}</li>)}</ol> : <ul className="rep-list">{b.items.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      </div>
    );
    case "kv": return <div className="sheet-box">{b.title ? <h3>{b.title}</h3> : null}{b.items.map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}</div>;
    case "stats": return (
      <div className="rep-stats">
        {b.items.map(([label, value, color]) => (
          <div key={label} style={{ "--c": color ?? "var(--s-teal)" } as CSSProperties}><b>{value}</b><span>{label}</span></div>
        ))}
      </div>
    );
  }
}

export function DocSheets({ d, pages }: { d: TimetableData; pages: DocPage[] }) {
  return (
    <>
      {pages.map((p, i) => (
        <SheetFrame key={i} d={d} title={p.title} pill={p.pill} meta={(p.meta ?? []).map(([k, v]) => [k, String(v)])}>
          {p.blocks.map((b, j) => <Block key={j} b={b} />)}
        </SheetFrame>
      ))}
    </>
  );
}
