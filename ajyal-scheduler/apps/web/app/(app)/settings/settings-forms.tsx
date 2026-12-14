"use client";
import { keepValues } from "@/components/crud/form-dialog";
import Image from "next/image";
import { useActionState, useEffect, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Save, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { deleteDemoData, removeHeaderLogo, updateSchool, uploadLogo, type ActionResult } from "./actions";

function useToast(state: ActionResult) {
  useEffect(() => {
    if (state.error) toast.error(state.error);
    else if (state.ok && state.message) toast.success(state.message);
  }, [state]);
}

type Branding = { ministry_line?: string; stage_line?: string; footer_slogan?: string;
  principal_title?: string; principal_name?: string; header_logos?: string[] };

export function SchoolForm({ name, shortName, branding }: { name: string; shortName: string | null; branding: Branding }) {
  const [state, action, pending] = useActionState(updateSchool, {});
  useToast(state);
  const field = (id: keyof Branding | "name" | "short_name", label: string, value?: string, hint?: string) => (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} defaultValue={value ?? ""} />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
  return (
    <form method="post" onSubmit={keepValues(action)} className="grid gap-4 md:grid-cols-2">
      {field("name", "اسم المدرسة", name)}
      {field("short_name", "الاسم المختصر", shortName ?? "")}
      {field("ministry_line", "سطر الجهة في الترويسة", branding.ministry_line, "مثال: وزارة التعليم — الإدارة العامة للتعليم بالمنطقة الشرقية")}
      {field("stage_line", "سطر المدرسة في الترويسة", branding.stage_line)}
      {field("footer_slogan", "شعار التذييل", branding.footer_slogan, "يظهر أسفل الجداول المطبوعة")}
      {field("principal_title", "صفة الموقّع", branding.principal_title)}
      {field("principal_name", "اسم الموقّع", branding.principal_name)}
      <div className="flex items-end md:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Save />} حفظ</Button>
      </div>
    </form>
  );
}

export function LogoForm({ slot, label }: { slot: "school" | "header"; label: string }) {
  const [state, action, pending] = useActionState(uploadLogo, {});
  useToast(state);
  return (
    <form method="post" onSubmit={keepValues(action)} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="slot" value={slot} />
      <div className="space-y-2">
        <Label htmlFor={`logo-${slot}`}>{label}</Label>
        <Input id={`logo-${slot}`} name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="max-w-xs" />
      </div>
      <Button type="submit" variant="outline" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Upload />} رفع</Button>
    </form>
  );
}

export function HeaderLogos({ urls, raw }: { urls: string[]; raw: string[] }) {
  const [pending, start] = useTransition();
  if (!urls.length) return <p className="text-sm text-muted-foreground">لا توجد شعارات إضافية للترويسة.</p>;
  return (
    <div className="flex flex-wrap gap-3">
      {urls.map((u, i) => (
        <div key={raw[i]} className="relative rounded-lg border bg-white p-2">
          <Image src={u} alt="شعار في الترويسة" width={96} height={64} className="h-16 w-auto object-contain" unoptimized />
          <button disabled={pending} aria-label="حذف الشعار"
            onClick={() => start(async () => { const r = await removeHeaderLogo(raw[i]); if (r.ok) toast.success(r.message); })}
            className="absolute -left-2 -top-2 rounded-full bg-destructive p-1 text-white"><Trash2 className="size-3" /></button>
        </div>
      ))}
    </div>
  );
}

export function DemoDataButton() {
  const [pending, start] = useTransition();
  return (
    <Button variant="destructive" disabled={pending} onClick={() => {
      if (!confirm("سيتم حذف العام الدراسي التجريبي وجميع معلميه وفصوله وجداوله نهائيًا. هل أنت متأكد؟")) return;
      start(async () => {
        const r = await deleteDemoData();
        if (r.error) toast.error(r.error); else toast.success(r.message);
      });
    }}>
      {pending ? <Loader2 className="animate-spin" /> : <Trash2 />} حذف البيانات التجريبية
    </Button>
  );
}
