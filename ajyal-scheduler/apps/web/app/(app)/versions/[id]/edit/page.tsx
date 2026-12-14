import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadTimetable } from "@/lib/timetable";
import { CopyDialog } from "../../versions-client";
import { Editor } from "./editor";

export const metadata = { title: "تعديل الجدول" };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requirePermission((p) => p.can_write);
  const { id } = await params;
  const d = await loadTimetable(id);
  if (!d) notFound();
  const v = d.version;
  if (v.status !== "draft") {
    return (
      <Card><CardContent className="flex flex-col items-center gap-3 py-14 text-center">
        <Lock className="size-10 text-muted-foreground" />
        <p className="font-semibold">«{v.name}» {v.status === "approved" ? "معتمد" : "مؤرشف"} ولا يُعدَّل مباشرة</p>
        <p className="max-w-md text-sm text-muted-foreground">أنشئ نسخة مسودة منه وعدّلها، ثم اعتمدها لتحل محله. يبقى هذا الإصدار محفوظًا للرجوع إليه.</p>
        <div className="flex items-center gap-2 rounded-lg border px-3 py-1"><span className="text-sm">إنشاء نسخة للتعديل</span>
          <CopyDialog v={{ id: v.id, name: v.name, kind: v.kind, status: v.status, notes: null }} /></div>
        <Link className="text-sm text-primary" href="/versions">العودة إلى الإصدارات</Link>
      </CardContent></Card>
    );
  }
  const sb = await createClient();
  const { data: conflicts } = await sb.rpc("version_conflicts", { p_version: id });
  const { branding: _b, ...rest } = d;
  void _b;
  return <Editor data={rest} conflicts={conflicts ?? []} canOverride={profile.can_override} />;
}
