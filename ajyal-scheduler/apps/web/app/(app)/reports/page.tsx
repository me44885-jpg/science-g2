import Link from "next/link";
import {
  AlertTriangle, BarChart3, CalendarClock, CalendarDays, CalendarX2, ClipboardList, Clock, DoorOpen, FileSpreadsheet,
  FileText, GraduationCap, Hourglass, Printer, Scale, School, ShieldAlert, Users, type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getProfile } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "التقارير والتصدير" };

type Item = { key: string; title: string; desc: string; icon: LucideIcon; perStage?: boolean; params: Record<string, string> };

const TIMETABLES: Item[] = [
  { key: "school", title: "جدول المدرسة الشامل", desc: "العام للفصول والمعلمين والمناوبات لكل المراحل (A3)", icon: School, params: { view: "school" } },
  { key: "stage-classes", title: "الجدول العام للفصول", desc: "كل فصول المرحلة خلال الأسبوع", icon: CalendarDays, perStage: true, params: { view: "stage-classes" } },
  { key: "stage-teachers", title: "الجدول العام للمعلمين", desc: "كل معلمي المرحلة مع النصاب", icon: Users, perStage: true, params: { view: "stage-teachers" } },
  { key: "class", title: "جداول الفصول", desc: "ورقة لكل فصل", icon: GraduationCap, perStage: true, params: { view: "class", all: "1" } },
  { key: "teacher", title: "جداول المعلمين", desc: "ورقة لكل معلم بحصصه ومناوباته", icon: ClipboardList, perStage: true, params: { view: "teacher", all: "1" } },
  { key: "duty", title: "جدول المناوبات", desc: "المواقع والأيام مع الإشراف والتعليمات", icon: CalendarClock, perStage: true, params: { view: "duty", all: "1" } },
  { key: "room", title: "جداول الغرف", desc: "المختبرات والمرافق", icon: DoorOpen, params: { view: "room", all: "1" } },
  { key: "timing", title: "التوقيت الزمني", desc: "أوقات الحصص والفسح لكل مرحلة", icon: Clock, params: { view: "timing" } },
];

const REPORT_ITEMS: Item[] = [
  { key: "loads", title: "تقرير أنصبة المعلمين", desc: "المسند مقابل المستهدف لكل معلم، والمتبقي والزائد", icon: BarChart3, perStage: true, params: { report: "loads" } },
  { key: "last", title: "تقرير الحصص الأخيرة", desc: "عدد الحصص الأخيرة لكل معلم في كل يوم", icon: Hourglass, perStage: true, params: { report: "last" } },
  { key: "fairness", title: "تقرير العدالة الأسبوعية", desc: "درجة كل معلم ومؤشرات العبء", icon: Scale, perStage: true, params: { report: "fairness" } },
  { key: "conflicts", title: "تقرير التعارضات", desc: "التعارضات المفتوحة والتجاوزات المعتمدة", icon: ShieldAlert, params: { report: "conflicts" } },
  { key: "unassigned", title: "تقرير الحصص غير المسندة", desc: "حصص لم توضع، وحصص بلا معلم، ومناوبات ناقصة", icon: AlertTriangle, perStage: true, params: { report: "unassigned" } },
];

const STATUS: Record<string, [string, "success" | "warning" | "muted"]> = {
  approved: ["معتمد", "success"], draft: ["مسودة", "warning"], archived: ["مؤرشف", "muted"],
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ v?: string; stage?: string }> }) {
  const [profile, sp] = await Promise.all([getProfile(), searchParams]);
  const sb = await createClient();
  const { data: vs } = await sb.from("schedule_versions").select("id, name, status, updated_at").order("updated_at", { ascending: false });
  const versions = (vs ?? []).sort((a, b) => (a.status === "approved" ? -1 : 0) - (b.status === "approved" ? -1 : 0));
  const staff = profile.role_code !== "viewer";

  if (!versions.length) {
    return (
      <Card><CardContent className="flex flex-col items-center gap-3 py-16 text-center">
        <CalendarX2 className="size-10 text-muted-foreground" />
        <p className="font-semibold">لا توجد جداول للتصدير بعد</p>
        <p className="text-sm text-muted-foreground">{staff ? "أنشئ جدولًا أولًا من «إنشاء الجدول الذكي»." : "ستظهر هنا الجداول بعد اعتمادها."}</p>
      </CardContent></Card>
    );
  }
  const v = versions.find((x) => x.id === sp.v) ?? versions[0];
  const { data: stages } = await sb.from("stages").select("id, name").eq("is_active", true).order("sort_order");
  const stage = (stages ?? []).find((s) => s.id === sp.stage)?.id;
  const self = (extra: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, val] of Object.entries({ v: v.id, stage, ...extra })) if (val) u.set(k, val);
    return `/reports?${u}`;
  };
  const [st, sv] = STATUS[v.status] ?? ["", "muted"];

  const Row = ({ it }: { it: Item }) => {
    const p = new URLSearchParams({ v: v.id, ...it.params });
    if (it.perStage && stage) p.set("stage", stage);
    const exp = (format: string) => `/api/export?${new URLSearchParams({ ...Object.fromEntries(p), format })}`;
    const pr = new URLSearchParams(Object.fromEntries([...p].filter(([k]) => k !== "v")));
    if (it.params.view === "school") { pr.set("view", "stage-classes"); pr.set("all", "1"); }
    pr.set("auto", "1");
    const Icon = it.icon;
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3" data-export={it.key}>
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-teal/10 text-teal"><Icon className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-navy">{it.title}</p>
          <p className="text-xs text-muted-foreground">{it.desc}{it.perStage && stage ? ` · ${stages?.find((s) => s.id === stage)?.name}` : ""}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" asChild><a href={exp("xlsx")}><FileSpreadsheet className="text-emerald-600" /> Excel</a></Button>
          <Button size="sm" variant="outline" asChild><a href={exp("pdf")}><FileText className="text-red-600" /> PDF</a></Button>
          <Button size="sm" variant="ghost" asChild><Link href={`/print/${v.id}?${pr}`} target="_blank"><Printer /> طباعة</Link></Button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-navy">التقارير والتصدير</h1>
        <p className="mt-1 text-sm text-muted-foreground">ملفات Excel وPDF منسقة بالعربية وبهوية المدرسة، أو طباعة مباشرة من المتصفح.</p>
      </div>

      <Card><CardContent className="space-y-3 py-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-navy">الإصدار:</span>
          {versions.map((x) => (
            <Link key={x.id} href={self({ v: x.id })} className={cn("rounded-full border px-3 py-1", x.id === v.id ? "border-teal bg-teal text-white" : "hover:bg-muted")}>
              {x.name}{x.status === "approved" ? " ✓" : x.status === "archived" ? " (مؤرشف)" : ""}
            </Link>
          ))}
          <Badge variant={sv}>{st}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-navy">المرحلة:</span>
          <Link href={self({ stage: undefined })} className={cn("rounded-full border px-3 py-1", !stage ? "border-navy bg-navy text-white" : "hover:bg-muted")}>كل المراحل</Link>
          {(stages ?? []).map((s) => (
            <Link key={s.id} href={self({ stage: s.id })} className={cn("rounded-full border px-3 py-1", s.id === stage ? "border-navy bg-navy text-white" : "hover:bg-muted")}>{s.name}</Link>
          ))}
        </div>
        {v.status !== "approved" ? <p className="text-xs text-amber-700">هذا الإصدار مسودة: تُطبع عليه عبارة «مسودة غير معتمدة».</p> : null}
      </CardContent></Card>

      <section className="space-y-2">
        <h2 className="font-bold text-navy">الجداول</h2>
        <div className="grid gap-2 xl:grid-cols-2">{TIMETABLES.map((it) => <Row key={it.key} it={it} />)}</div>
      </section>

      {staff ? (
        <section className="space-y-2">
          <h2 className="font-bold text-navy">التقارير</h2>
          <div className="grid gap-2 xl:grid-cols-2">{REPORT_ITEMS.map((it) => <Row key={it.key} it={it} />)}</div>
          <p className="text-xs text-muted-foreground">
            تُحسب التقارير من الإصدار كما هو الآن، بما فيه التعديلات اليدوية. تقرير العدالة يحتاج محرك الجدولة قيد التشغيل.
            وبيانات المدرسة نفسها (المعلمون والمواد والفصول والأنصبة) تُصدَّر من <Link className="text-teal underline" href="/import">الاستيراد والتصدير</Link>.
          </p>
        </section>
      ) : null}
    </div>
  );
}
