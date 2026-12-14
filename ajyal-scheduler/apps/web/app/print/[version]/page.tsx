import { notFound } from "next/navigation";
import { Sheet, VIEW_LABELS, index, viewItems, type ViewKind } from "@/components/sheets/sheets";
import { PrintBar } from "@/components/timetables/print-bar";
import { getProfile } from "@/lib/auth";
import { loadTimetable } from "@/lib/timetable";

export const metadata = { title: "طباعة الجداول — جدول أجيال المواهب" };

/** صفحة طباعة مستقلة عن إطار التطبيق: ورقة واحدة أو كل أوراق النوع (all=1) */
export default async function PrintPage({ params, searchParams }: {
  params: Promise<{ version: string }>; searchParams: Promise<{ view?: string; id?: string; stage?: string; all?: string; auto?: string }>;
}) {
  await getProfile();
  const [{ version }, sp] = await Promise.all([params, searchParams]);
  const d = await loadTimetable(version);
  if (!d) notFound();
  const view = (sp.view && sp.view in VIEW_LABELS ? sp.view : "class") as ViewKind;
  const ids = sp.all ? viewItems(d, view, sp.stage).map((x) => x.id) : sp.id ? [sp.id] : viewItems(d, view, sp.stage).slice(0, 1).map((x) => x.id);
  const ix = index(d);
  return (
    <div className="min-h-screen bg-[#eef1f6] p-4 print:bg-white print:p-0">
      <PrintBar count={ids.length} label={VIEW_LABELS[view]} auto={sp.auto === "1"} />
      <div className="sheet-pages">{ids.map((id) => <Sheet key={id} ix={ix} view={view} id={id} />)}</div>
    </div>
  );
}
