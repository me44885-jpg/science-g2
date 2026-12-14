/**
 * نموذج المستند العام الذي يرسمه المحرك إلى Excel/PDF، وتعرضه صفحة الطباعة HTML.
 * انظر services/engine/ajyal_engine/export.py للمواصفة نفسها.
 */
export type CellKind = "head" | "day" | "gap" | "off" | "lesson" | "duty" | "total" | "plain" | "warn" | "ok" | "muted";

export type DocCell = {
  t?: string;      // النص
  s?: string;      // سطر فرعي (المعلم مثلًا)
  g?: string;      // وسم صغير (وزاري، ناقص…)
  c?: string | null; // لون المادة
  k?: CellKind;
  cs?: number;     // امتداد أفقي
  rs?: number;     // امتداد رأسي
  b?: boolean;
};
/** null = خلية مغطاة بامتداد خلية سابقة */
export type DocValue = DocCell | string | number | null;

export type DocBlock =
  | { type: "grid"; title?: string; rows: DocValue[][]; header_rows?: number; col_widths?: number[]; dense?: boolean; row_mm?: number }
  | { type: "list"; title?: string; items: string[]; ordered?: boolean }
  | { type: "kv"; title?: string; items: [string, string][] }
  | { type: "stats"; title?: string; items: [string, string | number, string?][] };

export type DocPage = { title: string; subtitle?: string; pill?: string; sheet?: string; meta?: [string, string | number][]; blocks: DocBlock[] };

export type DocBranding = {
  school_name: string; ministry_line?: string; stage_line?: string; slogan?: string; principal_title?: string;
  principal_name?: string; year_name?: string; version_name?: string; printed_at?: string; logo?: string;
};

export type DocModel = {
  title: string; filename: string; paper?: "A4" | "A3"; orientation?: "landscape" | "portrait";
  branding: DocBranding; pages: DocPage[];
};

export const asCell = (v: DocValue): DocCell | null =>
  v === null ? null : typeof v === "object" ? v : { t: String(v) };
