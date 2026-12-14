import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Profile } from "@/lib/auth";
import { storageUrl } from "@/lib/logo";
import { loadTimetable, type TimetableData } from "@/lib/timetable";
import { createClient } from "@/lib/supabase/server";
import { REPORTS, reportPages, type ReportKind } from "./analytics";
import type { DocModel, DocPage } from "./doc";
import { timetablePages, viewIds, type TimetableView } from "./timetable-docs";

export const VIEW_TITLES: Record<TimetableView | "school", string> = {
  class: "جداول الفصول", teacher: "جداول المعلمين", room: "جداول الغرف", "stage-classes": "الجدول العام للفصول",
  "stage-teachers": "الجدول العام للمعلمين", duty: "جدول المناوبات", timing: "التوقيت الزمني", school: "جدول المدرسة الشامل",
};

export type ExportQuery = { version: string; view?: string; report?: string; stage?: string; id?: string; all?: boolean };
export class ExportError extends Error { constructor(msg: string, public status = 400) { super(msg); } }

export const isReport = (r?: string): r is ReportKind => !!r && r in REPORTS;
const isView = (v?: string): v is TimetableView | "school" => !!v && v in VIEW_TITLES;

/** الشعار data-URI ليُضمَّن في Excel/PDF (ملف محلي أو رابط عام) */
async function logoData(src: string): Promise<string | undefined> {
  try {
    if (src.startsWith("/files/")) {
      const r = await fetch(storageUrl(src), { signal: AbortSignal.timeout(5000) });
      if (!r.ok) return undefined;
      return `data:${r.headers.get("content-type") ?? "image/png"};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
    }
    const file = path.join(process.cwd(), "public", src.replace(/^\/+/, ""));
    return `data:image/webp;base64,${(await readFile(file)).toString("base64")}`;
  } catch { return undefined; }
}

function stamp(d: Date = new Date()) {
  return d.toLocaleDateString("ar-SA-u-nu-latn-ca-gregory", { year: "numeric", month: "2-digit", day: "2-digit" });
}

/**
 * يبني المستند المطلوب. الصلاحيات:
 *  - الجداول: كل من يستطيع رؤية الإصدار (المشاهد يرى المعتمد فقط عبر RLS).
 *  - التقارير التحليلية: المدير ومسؤول الجدولة فقط.
 */
export async function buildDoc(q: ExportQuery, profile: Profile): Promise<{ doc: DocModel; data: TimetableData }> {
  const data = await loadTimetable(q.version);
  if (!data) throw new ExportError("الإصدار غير موجود أو غير متاح لك", 404);
  const stage = q.stage && data.stages.some((s) => s.id === q.stage) ? q.stage : undefined;
  let pages: DocPage[], title: string, paper: DocModel["paper"] = "A4";

  if (isReport(q.report)) {
    if (profile.role_code === "viewer") throw new ExportError("التقارير متاحة للإدارة ومسؤول الجدولة فقط", 403);
    const sb = await createClient();
    const { data: v } = await sb.from("schedule_versions").select("academic_year_id").eq("id", q.version).single();
    pages = await reportPages(q.report, data, v!.academic_year_id, stage);
    title = REPORTS[q.report];
  } else {
    const view = isView(q.view) ? q.view : "class";
    if (view === "school") {
      pages = [...timetablePages(data, "stage-classes", viewIds(data, "stage-classes")),
        ...timetablePages(data, "stage-teachers", viewIds(data, "stage-teachers")),
        ...timetablePages(data, "duty", viewIds(data, "duty"))];
      paper = "A3";
    } else {
      const ids = q.all || !q.id ? viewIds(data, view, stage) : [q.id];
      pages = timetablePages(data, view, q.all ? ids : ids.slice(0, 1));
      if (view === "stage-classes" || view === "stage-teachers") paper = "A3";
    }
    if (!pages.length) throw new ExportError("لا توجد أوراق لهذا الاختيار");
    title = q.id && !q.all && pages.length === 1 ? pages[0].title : VIEW_TITLES[view];
  }

  const b = data.branding;
  const draft = data.version.status !== "approved";
  const stageName = stage ? data.stages.find((s) => s.id === stage)?.name : undefined;
  const doc: DocModel = {
    title, paper, orientation: "landscape",
    filename: [title, stageName, data.version.name].filter(Boolean).join(" - "),
    branding: {
      school_name: b.school_name, ministry_line: b.ministry_line, stage_line: b.stage_line, slogan: b.footer_slogan,
      principal_title: b.principal_title ?? "مدير المدرسة", principal_name: b.principal_name ?? "",
      year_name: b.year_name ? `العام الدراسي ${b.year_name}` : undefined,
      version_name: `${data.version.name}${draft ? " (مسودة غير معتمدة)" : ""}`,
      printed_at: stamp(), logo: await logoData(b.logo),
    },
    pages,
  };
  return { doc, data };
}

/** اسم ملف آمن يبقى عربيًا (Content-Disposition بترميز RFC 5987) */
export function fileName(name: string, ext: string) {
  const clean = name.replace(/[\\/:*?"<>|\n\r]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 120) || "تصدير";
  return `${clean}.${ext}`;
}
