import Link from "next/link";
import { AlertTriangle, CheckCircle2, GitBranch, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { VERSION_KINDS } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { CompareForm, VersionActions } from "./versions-client";

export const metadata = { title: "الإصدارات" };
const STATUS: Record<string, [string, "success" | "warning" | "muted"]> = {
  approved: ["معتمد", "success"], draft: ["مسودة", "warning"], archived: ["مؤرشف", "muted"],
};
const fmt = (d: string) => new Date(d).toLocaleString("ar-SA-u-nu-latn-ca-gregory", { dateStyle: "medium", timeStyle: "short" });

export default async function VersionsPage() {
  const profile = await requirePermission((p) => p.role_code !== "viewer");
  const sb = await createClient();
  const { data } = await sb.from("schedule_versions")
    .select("id, name, kind, status, notes, created_at, updated_at, approved_at, fairness_score, parent_version_id, academic_years(name)")
    .order("created_at", { ascending: false });
  const versions = data ?? [];
  const stats = await Promise.all(versions.map(async (v) => {
    const [e, c, l] = await Promise.all([
      sb.from("schedule_entries").select("id", { count: "exact", head: true }).eq("version_id", v.id),
      sb.rpc("version_conflicts", { p_version: v.id }),
      sb.from("schedule_change_log").select("id", { count: "exact", head: true }).eq("version_id", v.id).neq("action", "copy"),
    ]);
    return { entries: e.count ?? 0, conflicts: (c.data ?? []).filter((x) => !x.overridden).length, overrides: (c.data ?? []).filter((x) => x.overridden).length, edits: l.count ?? 0 };
  }));
  const name = new Map(versions.map((v) => [v.id, v.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-navy"><GitBranch className="text-primary" /> الإصدارات</h1>
          <p className="mt-1 text-sm text-muted-foreground">كل جدول يُنشأ أو يُنسخ يُحفظ إصدارًا مستقلًا. المعتمد يظهر للمشاهدين ولا يُعدَّل إلا بإنشاء نسخة منه، والسابق يُؤرشف ولا يُحذف.</p>
        </div>
        <Button asChild><Link href="/generate"><Sparkles /> إنشاء جدول جديد</Link></Button>
      </div>

      {versions.length > 1 ? (
        <Card><CardHeader><CardTitle className="text-base">مقارنة إصدارين</CardTitle></CardHeader>
          <CardContent><CompareForm versions={versions.map((v) => ({ id: v.id, label: `${v.name} (${STATUS[v.status]?.[0] ?? v.status})` }))} /></CardContent></Card>
      ) : null}

      {!versions.length ? (
        <Card><CardContent className="py-14 text-center text-sm text-muted-foreground">لا توجد إصدارات بعد. أنشئ أول جدول من «إنشاء الجدول الذكي».</CardContent></Card>
      ) : (
        <div className="grid gap-3">
          {versions.map((v, i) => {
            const s = stats[i]; const [st, sv] = STATUS[v.status] ?? [v.status, "muted"];
            return (
              <Card key={v.id} data-version={v.name} className={v.status === "approved" ? "border-success/40 ring-1 ring-success/20" : undefined}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-navy">{v.name}</span>
                      <Badge variant={sv}>{st}</Badge>
                      <Badge variant="navy">{VERSION_KINDS.find((k) => k.value === v.kind)?.label ?? v.kind}</Badge>
                      {s.conflicts ? <Badge variant="destructive"><AlertTriangle className="size-3" /> {s.conflicts} تعارض</Badge>
                        : <Badge variant="success"><CheckCircle2 className="size-3" /> بلا تعارضات</Badge>}
                      {s.overrides ? <Badge variant="warning">{s.overrides} تجاوز إداري</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {s.entries} حصة · {s.edits} تعديل يدوي{v.fairness_score != null ? ` · العدالة ${Math.round(Number(v.fairness_score))}%` : ""}
                      {" · "}أُنشئ {fmt(v.created_at)}{v.updated_at !== v.created_at ? ` · آخر تعديل ${fmt(v.updated_at)}` : ""}
                      {v.approved_at ? ` · اعتُمد ${fmt(v.approved_at)}` : ""}
                      {v.parent_version_id ? <> · منسوخ من <Link className="text-primary underline-offset-2 hover:underline" href={`/versions/compare?a=${v.parent_version_id}&b=${v.id}`}>«{name.get(v.parent_version_id) ?? "إصدار سابق"}» (قارن)</Link></> : null}
                    </p>
                    {v.notes ? <p className="text-xs">{v.notes}</p> : null}
                  </div>
                  <VersionActions v={{ id: v.id, name: v.name, kind: v.kind, status: v.status, notes: v.notes }} canApprove={profile.can_approve} conflicts={s.conflicts} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
