import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MakeCurrentButton, NewYearForm } from "./years-forms";

export default async function YearsPage() {
  await requirePermission((p) => p.role_code === "admin");
  const sb = await createClient();
  const { data: years } = await sb.from("academic_years")
    .select("id, name, starts_on, ends_on, is_current, is_demo, stages(count), schedule_versions(count)")
    .order("starts_on", { ascending: false });
  const list = years ?? [];
  const current = list.find((y) => y.is_current);
  const count = (x: unknown) => (Array.isArray(x) ? (x[0] as { count: number } | undefined)?.count ?? 0 : 0);

  return (
    <>
      <PageHeader title="الأعوام الدراسية"
        description="لكل عام مراحله وفصوله وجداوله المستقلة، والجداول السابقة تبقى محفوظة كما هي" />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader><CardTitle>الأعوام</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm" data-testid="years">
              <thead className="text-muted-foreground">
                <tr className="border-b text-start"><th className="py-2 text-start">العام</th><th className="text-start">المدة</th>
                  <th>المراحل</th><th>الإصدارات</th><th /></tr>
              </thead>
              <tbody>
                {list.map((y) => (
                  <tr key={y.id} className="border-b last:border-0" data-year={y.name}>
                    <td className="py-2 font-medium">
                      {y.name}{" "}
                      {y.is_current ? <Badge>الحالي</Badge> : null}{" "}
                      {y.is_demo ? <Badge variant="warning">تجريبي</Badge> : null}
                    </td>
                    <td className="tabular-nums text-muted-foreground" dir="ltr">{y.starts_on} → {y.ends_on}</td>
                    <td className="text-center tabular-nums">{count(y.stages)}</td>
                    <td className="text-center tabular-nums">{count(y.schedule_versions)}</td>
                    <td className="text-end">{y.is_current ? null : <MakeCurrentButton id={y.id} name={y.name} />}</td>
                  </tr>
                ))}
                {list.length === 0 ? <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">لا توجد أعوام بعد. أنشئ العام الأول من النموذج.</td></tr> : null}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>عام دراسي جديد</CardTitle>
            <CardDescription>في بداية كل عام: أنشئ العام بنسخ هيكل العام السابق، ثم عدّل ما تغيّر وأنشئ الجدول.</CardDescription>
          </CardHeader>
          <CardContent>
            <NewYearForm years={list.map((y) => ({ id: y.id, name: y.name }))} currentId={current?.id ?? null} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
