"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import { Archive, BadgeCheck, Copy, Eye, GitCompare, Loader2, Pencil, Printer } from "lucide-react";
import { DeleteButton, FormDialog, keepValues, useRunAction , useToastAction } from "@/components/crud/form-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { VERSION_KINDS } from "@/lib/labels";
import { approveVersion, archiveVersion, copyVersion, deleteVersion, renameVersion } from "./actions";

export type VRow = { id: string; name: string; kind: string; status: string; notes: string | null };
const kinds = VERSION_KINDS.map((k) => ({ value: k.value, label: k.label }));

export function CopyDialog({ v, label = "نسخة للتعديل", restore }: { v: VRow; label?: string; restore?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [, action, pending] = useToastAction(copyVersion, (r) => { setOpen(false); if (r.id) router.push(`/versions/${r.id}/edit`); });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title={label} aria-label={`${label}: ${v.name}`}>{restore ? <Copy className="text-primary" /> : <Copy />}</Button>
      </DialogTrigger>
      <DialogContent title={restore ? "استعادة إصدار سابق" : "نسخة قابلة للتعديل"}
        description={restore ? "تُنشأ مسودة جديدة مطابقة لهذا الإصدار، ويبقى الأصل محفوظًا كما هو." : "تُنشأ مسودة مطابقة يمكنك تعديلها ثم اعتمادها؛ الأصل لا يتغير."}>
        {open ? (
          <form method="post" className="space-y-4" onSubmit={keepValues(action)}>
            <input type="hidden" name="id" value={v.id} />
            <div className="space-y-1.5"><Label htmlFor="cp-name">اسم الإصدار الجديد</Label>
              <Input id="cp-name" name="name" defaultValue={`${v.name} — ${restore ? "مستعاد" : "معدّل"}`} /></div>
            <div className="space-y-1.5"><Label htmlFor="cp-kind">النوع</Label>
              <NativeSelect id="cp-kind" name="kind" defaultValue={restore ? v.kind : v.kind === "regular" ? "revised" : v.kind}>
                {kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </NativeSelect></div>
            <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Copy />} إنشاء النسخة</Button>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function VersionActions({ v, canApprove, conflicts }: { v: VRow; canApprove: boolean; conflicts: number }) {
  const { pending, run } = useRunAction();
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center justify-end gap-0.5">
      <Button variant="ghost" size="icon" asChild title="عرض"><Link href={`/timetables?v=${v.id}`} aria-label={`عرض ${v.name}`}><Eye /></Link></Button>
      <Button variant="ghost" size="icon" asChild title="طباعة الجداول"><Link href={`/print/${v.id}?view=class&all=1`} target="_blank" aria-label={`طباعة ${v.name}`}><Printer /></Link></Button>
      {v.status === "draft" ? <Button variant="ghost" size="icon" asChild title="تعديل الجدول"><Link href={`/versions/${v.id}/edit`} aria-label={`تعديل ${v.name}`}><Pencil className="text-primary" /></Link></Button> : null}
      <FormDialog mode="edit" title="بيانات الإصدار" action={renameVersion} values={{ ...v, notes: v.notes ?? "" }}
        trigger={<Button variant="ghost" size="icon" title="الاسم والنوع" aria-label={`بيانات ${v.name}`}><span className="text-xs font-bold">Aa</span></Button>}
        fields={[{ type: "hidden", name: "id" }, { type: "text", name: "name", label: "الاسم", required: true },
          { type: "select", name: "kind", label: "النوع", options: kinds }, { type: "textarea", name: "notes", label: "ملاحظات" }]} />
      <CopyDialog v={v} restore={v.status !== "draft"} label={v.status === "draft" ? "نسخة" : "استعادة كنسخة"} />
      {canApprove && v.status !== "approved" ? (
        <Button variant="ghost" size="icon" title={conflicts ? "لا يمكن الاعتماد: توجد تعارضات" : "اعتماد"} aria-label={`اعتماد ${v.name}`} disabled={pending || conflicts > 0}
          onClick={() => confirm(`اعتماد «${v.name}»؟ سيظهر للمشاهدين، ويُؤرشف الجدول المعتمد السابق من النوع نفسه، ولا يمكن تعديله بعد ذلك إلا بنسخة.`)
            && run(() => approveVersion(v.id), () => startTransition(() => router.refresh()))}>
          {pending ? <Loader2 className="animate-spin" /> : <BadgeCheck className="text-success" />}
        </Button>
      ) : null}
      {v.status !== "archived" && (v.status === "draft" || canApprove) ? (
        <Button variant="ghost" size="icon" title="أرشفة" aria-label={`أرشفة ${v.name}`} disabled={pending}
          onClick={() => confirm(`أرشفة «${v.name}»؟ يبقى محفوظًا للرجوع إليه.`) && run(() => archiveVersion(v.id))}><Archive /></Button>
      ) : null}
      {v.status === "draft" ? <DeleteButton action={() => deleteVersion(v.id)} confirmText={`حذف المسودة «${v.name}» نهائيًا؟`} /> : null}
    </div>
  );
}

export function CompareForm({ versions }: { versions: { id: string; label: string }[] }) {
  const router = useRouter();
  const [a, setA] = useState(versions[1]?.id ?? versions[0]?.id ?? "");
  const [b, setB] = useState(versions[0]?.id ?? "");
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1"><Label htmlFor="cmp-a">الإصدار (قبل)</Label>
        <NativeSelect id="cmp-a" value={a} onChange={(e) => setA(e.target.value)} className="min-w-56">{versions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</NativeSelect></div>
      <div className="space-y-1"><Label htmlFor="cmp-b">الإصدار (بعد)</Label>
        <NativeSelect id="cmp-b" value={b} onChange={(e) => setB(e.target.value)} className="min-w-56">{versions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</NativeSelect></div>
      <Button variant="navy" disabled={!a || !b || a === b} onClick={() => router.push(`/versions/compare?a=${a}&b=${b}`)}><GitCompare /> مقارنة</Button>
    </div>
  );
}
