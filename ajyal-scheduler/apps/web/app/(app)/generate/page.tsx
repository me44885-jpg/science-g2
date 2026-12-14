import Link from "next/link";
import { Cpu, ListChecks, Scale, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getCurrentYear, requirePermission } from "@/lib/auth";
import { getStages } from "@/lib/data";
import { RUN_STATUS } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { DeleteRunButton, GenerateForm, RuleRow } from "./generate-client";

export default async function GeneratePage() {
  await requirePermission((p) => p.role_code === "admin" || p.role_code === "scheduler");
  const [stages, year] = await Promise.all([getStages(), getCurrentYear()]);
  const sb = await createClient();
  const [{ data: runs }, { data: rules }] = await Promise.all([
    sb.from("schedule_runs").select("id, status, created_at, finished_at, stage_ids, params, fairness_score, summary, error, version_id")
      .eq("academic_year_id", year?.id ?? "").order("created_at", { ascending: false }).limit(15),
    sb.from("scheduling_rules").select("id, code, name, description, is_hard, is_enabled, weight")
      .eq("academic_year_id", year?.id ?? "").order("is_hard", { ascending: false }).order("weight", { ascending: false }),
  ]);
  const running = (runs ?? []).find((r) => r.status === "running" || r.status === "queued");
  const stageName = new Map(stages.map((s) => [s.id, s.name]));
  const hard = (rules ?? []).filter((r) => r.is_hard), soft = (rules ?? []).filter((r) => !r.is_hard);

  return (
    <>
      <PageHeader title="إنشاء الجدول الذكي"
        description="محرك تحسين رياضي (Google OR-Tools CP-SAT) ينشئ جدول الحصص والمناوبات معًا دون أي تعارض إلزامي، ويوازن القيود التفضيلية بالأوزان أدناه" />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-5 text-primary" /> تشغيل جديد</CardTitle></CardHeader>
          <CardContent>
            <GenerateForm stages={stages.map((s) => ({ id: s.id, name: s.name }))} runningId={running?.id ?? null} />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="flex items-center gap-2"><Cpu className="size-5 text-navy" /> كيف يعمل المحرك؟</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>١. <b className="text-foreground">الفحص المسبق</b>: يكشف خلال ثوانٍ الاستحالات الواضحة (فصل يحتاج حصصًا أكثر من المتاح، معلم بلا وقت كافٍ، مناوبات أكثر من طاقة المعلمين…).</p>
            <p>٢. <b className="text-foreground">الحل</b>: يضع كل الحصص والمناوبات بحيث لا يتعارض معلم أو فصل أو غرفة، مع احتساب المعلم المشترك بالوقت الفعلي للمرحلتين.</p>
            <p>٣. <b className="text-foreground">التحسين</b>: يقلل الحصص المتتالية والفجوات، ويوزع الحصص الأخيرة والمناوبات بعدالة طوال المهلة المحددة.</p>
            <p>٤. <b className="text-foreground">التحقق</b>: يُفحص الجدول بمدقق مستقل ثم بقاعدة البيانات قبل حفظه كإصدار «مسودة». عند الاستحالة يُعرض السبب الدقيق ولا يُحفظ جدول ناقص.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><ListChecks className="size-5" /> سجل التشغيل</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>الوقت</TH><TH>المراحل</TH><TH>اسم الإصدار</TH><TH>الحالة</TH><TH>العدالة</TH><TH>الحصص / المناوبات</TH><TH /></TR></THead>
            <TBody>
              {(runs ?? []).map((r) => {
                const st = RUN_STATUS[r.status] ?? RUN_STATUS.failed;
                const p = (r.params ?? {}) as { version_name?: string };
                const s = (r.summary ?? {}) as { entries?: number; duties?: number };
                return (
                  <TR key={r.id}>
                    <TD className="whitespace-nowrap text-xs">{new Date(r.created_at).toLocaleString("ar-SA-u-nu-latn-ca-gregory", { dateStyle: "short", timeStyle: "short" })}</TD>
                    <TD className="text-xs">{r.stage_ids.map((id: string) => stageName.get(id) ?? "—").join("، ")}</TD>
                    <TD>{p.version_name || "—"}</TD>
                    <TD><Badge variant={st.variant}>{st.label}</Badge></TD>
                    <TD>{r.fairness_score != null ? `${r.fairness_score}%` : "—"}</TD>
                    <TD className="text-xs">{s.entries != null ? `${s.entries} / ${s.duties ?? 0}` : r.error ? <span className="text-destructive">{r.error}</span> : "—"}</TD>
                    <TD className="whitespace-nowrap">
                      <Link className="text-sm text-primary hover:underline" href={`/generate/${r.id}`}>التفاصيل</Link>
                      {r.status !== "running" && r.status !== "queued" && !r.version_id ? <DeleteRunButton id={r.id} /> : null}
                    </TD>
                  </TR>
                );
              })}
              {!runs?.length ? <TR><TD colSpan={7} className="text-center text-muted-foreground">لم يُنشأ أي جدول بعد</TD></TR> : null}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Scale className="size-5 text-brand-orange" /> قواعد الجدولة وأوزانها</CardTitle>
          <p className="text-sm text-muted-foreground">القيود الإلزامية لا تُخالف أبدًا (بعضها يمكن تعطيله عند الحاجة). القيود التفضيلية يحاول المحرك تحقيقها، وكلما زاد الوزن زادت أولويتها.</p>
        </CardHeader>
        <CardContent className="grid gap-6 p-0 lg:grid-cols-2">
          <Table>
            <THead><TR><TH>القيد الإلزامي</TH><TH>مفعّل</TH><TH /></TR></THead>
            <TBody>{hard.map((r) => <RuleRow key={r.id} rule={r} />)}</TBody>
          </Table>
          <Table>
            <THead><TR><TH>القيد التفضيلي</TH><TH>مفعّل</TH><TH>الوزن</TH><TH /></TR></THead>
            <TBody>{soft.map((r) => <RuleRow key={r.id} rule={r} />)}</TBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
