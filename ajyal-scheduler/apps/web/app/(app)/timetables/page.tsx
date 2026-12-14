import Link from "next/link";
import { CalendarX2, FileSpreadsheet, FileText, Pencil, Printer } from "lucide-react";
import { Sheet, index, viewItems, type ViewKind } from "@/components/sheets/sheets";
import { TimetableControls } from "@/components/timetables/controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getProfile } from "@/lib/auth";
import { TIMETABLE_VIEWS, VERSION_KINDS } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { loadTimetable } from "@/lib/timetable";

export const metadata = { title: "عرض الجداول" };
const STATUS: Record<string, [string, "success" | "warning" | "muted"]> = {
  approved: ["معتمد", "success"], draft: ["مسودة", "warning"], archived: ["مؤرشف", "muted"],
};

export default async function TimetablesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [profile, sp] = await Promise.all([getProfile(), searchParams]);
  const sb = await createClient();
  const { data: vs } = await sb.from("schedule_versions").select("id, name, status, kind, updated_at").order("updated_at", { ascending: false });
  const versions = (vs ?? []).sort((a, b) => (a.status === "approved" ? -1 : 0) - (b.status === "approved" ? -1 : 0));
  if (!versions.length) {
    return (
      <Card><CardContent className="flex flex-col items-center gap-3 py-16 text-center">
        <CalendarX2 className="size-10 text-muted-foreground" />
        <p className="font-semibold">لا توجد جداول للعرض بعد</p>
        <p className="text-sm text-muted-foreground">{profile.role_code === "viewer" ? "ستظهر هنا الجداول بعد اعتمادها من الإدارة." : "أنشئ جدولًا من صفحة «إنشاء الجدول الذكي»."}</p>
        {profile.role_code !== "viewer" ? <Button asChild><Link href="/generate">إنشاء الجدول الذكي</Link></Button> : null}
      </CardContent></Card>
    );
  }
  const vid = versions.find((v) => v.id === sp.v)?.id ?? versions[0].id;
  const d = (await loadTimetable(vid))!;
  const v = versions.find((x) => x.id === vid)!;
  const view = ((TIMETABLE_VIEWS as readonly string[]).includes(sp.view ?? "") ? sp.view : "class") as ViewKind | "school";
  const sheetView: ViewKind = view === "school" ? "stage-classes" : view;
  const perStage = ["stage-classes", "stage-teachers", "duty"].includes(view);
  const stage = sp.stage ?? (perStage ? d.stages[0]?.id : undefined);
  const items = viewItems(d, sheetView, view === "school" ? undefined : stage);
  const id = view === "school" ? undefined : items.find((x) => x.id === sp.id)?.id ?? items[0]?.id;
  const ids = view === "school" ? items.map((x) => x.id) : id ? [id] : [];
  const ix = index(d);

  const q = (extra: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, val] of Object.entries({ view: sheetView, stage: view === "school" ? undefined : stage, ...extra })) if (val) u.set(k, val);
    return `/print/${vid}?${u}`;
  };
  const [st, sv] = STATUS[v.status] ?? ["", "muted"];
  // تصدير ما يُعرض: الورقة الحالية، أو كل أوراق العرض الشامل
  const ex = (format: string) => {
    const u = new URLSearchParams({ v: vid, format, view });
    if (view !== "school" && stage) u.set("stage", stage);
    if (view !== "school" && id) u.set("id", id);
    return `/api/export?${u}`;
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">عرض الجداول</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {v.name} <Badge variant={sv}>{st}</Badge><Badge variant="navy">{VERSION_KINDS.find((k) => k.value === v.kind)?.label ?? v.kind}</Badge>
            <span>{d.entries.length} حصة · {d.duties.length} مناوبة</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {profile.can_write && v.status === "draft" ? <Button variant="outline" asChild><Link href={`/versions/${vid}/edit`}><Pencil /> تعديل الجدول</Link></Button> : null}
          {view !== "school" && id ? <Button variant="outline" asChild><Link href={q({ id, auto: "1" })} target="_blank"><Printer /> طباعة هذه الورقة</Link></Button> : null}
          <Button variant="outline" asChild><a href={ex("xlsx")}><FileSpreadsheet className="text-emerald-600" /> Excel</a></Button>
          <Button variant="outline" asChild><a href={ex("pdf")}><FileText className="text-red-600" /> PDF</a></Button>
          <Button asChild><Link href={q({ all: "1", auto: "1" })} target="_blank"><Printer /> طباعة الكل ({view === "school" ? ids.length : items.length})</Link></Button>
        </div>
      </div>
      <TimetableControls versions={versions.map((x) => ({ id: x.id, label: `${x.name}${x.status === "approved" ? " ✓" : x.status === "archived" ? " (مؤرشف)" : ""}` }))}
        stages={d.stages.map((s) => ({ id: s.id, label: s.name }))} items={["class", "teacher", "room"].includes(view) ? items : []}
        view={view} stage={sp.stage} id={id} />
      <div className="sheet-scroll"><div className="sheet-pages">
        {ids.length ? ids.map((x) => <Sheet key={x} ix={ix} view={sheetView} id={x} />) : <p className="text-sm text-muted-foreground">لا توجد عناصر لهذا العرض.</p>}
      </div></div>
    </div>
  );
}
