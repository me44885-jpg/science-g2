"use client";
import { startTransition, useActionState, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type ActionResult = { ok?: boolean; message?: string; error?: string; id?: string };
export type Option = { value: string; label: string; group?: string };

export type Field =
  | { type: "text" | "time" | "email"; name: string; label: string; required?: boolean; placeholder?: string; dir?: "ltr" | "rtl"; hint?: string; span?: 2 }
  | { type: "number"; name: string; label: string; min?: number; max?: number; required?: boolean; hint?: string; span?: 2 }
  | { type: "textarea"; name: string; label: string; rows?: number; hint?: string; span?: 2 }
  | { type: "color"; name: string; label: string; span?: 2 }
  | { type: "switch"; name: string; label: string; hint?: string; span?: 2 }
  | { type: "select"; name: string; label: string; options: Option[]; required?: boolean; empty?: string; hint?: string; span?: 2 }
  | { type: "checks"; name: string; label: string; options: Option[]; hint?: string; span?: 2; columns?: number }
  | { type: "hidden"; name: string };

type Values = Record<string, unknown>;

function FieldInput({ f, v }: { f: Field; v: unknown }) {
  const id = `f-${f.name}`;
  switch (f.type) {
    case "hidden":
      return <input type="hidden" name={f.name} value={String(v ?? "")} />;
    case "textarea":
      return <Textarea id={id} name={f.name} rows={f.rows ?? 3} defaultValue={String(v ?? "")} />;
    case "color":
      return (
        <div className="flex items-center gap-2">
          <input id={id} type="color" name={f.name} defaultValue={String(v ?? "#00876d")} className="h-10 w-16 cursor-pointer rounded border bg-card" />
        </div>
      );
    case "switch":
      return (
        <label className="flex h-10 cursor-pointer items-center gap-2">
          <input id={id} type="checkbox" name={f.name} defaultChecked={Boolean(v)} className="size-4 accent-[var(--primary)]" />
          <span className="text-sm text-muted-foreground">{f.hint ?? "نعم"}</span>
        </label>
      );
    case "select": {
      const groups = [...new Set(f.options.map((o) => o.group).filter(Boolean))] as string[];
      return (
        <NativeSelect id={id} name={f.name} defaultValue={String(v ?? "")} required={f.required}>
          {f.empty !== undefined || !f.required ? <option value="">{f.empty ?? "—"}</option> : null}
          {groups.length
            ? groups.map((g) => (
              <optgroup key={g} label={g}>
                {f.options.filter((o) => o.group === g).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </optgroup>))
            : f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </NativeSelect>
      );
    }
    case "checks": {
      const selected = new Set((v as string[] | undefined) ?? []);
      const groups = [...new Set(f.options.map((o) => o.group ?? ""))];
      return (
        <div className="max-h-56 space-y-3 overflow-y-auto rounded-lg border p-3">
          {groups.map((g) => (
            <div key={g} className="space-y-1.5">
              {g ? <p className="text-xs font-semibold text-muted-foreground">{g}</p> : null}
              <div className={cn("grid gap-1.5", f.columns === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2")}>
                {f.options.filter((o) => (o.group ?? "") === g).map((o) => (
                  <label key={o.value} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" name={f.name} value={o.value} defaultChecked={selected.has(o.value)} className="size-4 accent-[var(--primary)]" />
                    {o.label}
                  </label>
                ))}
              </div>
            </div>
          ))}
          {!f.options.length ? <p className="text-sm text-muted-foreground">لا توجد خيارات</p> : null}
        </div>
      );
    }
    case "number":
      return <Input id={id} name={f.name} type="number" inputMode="numeric" min={f.min} max={f.max} required={f.required} defaultValue={v == null ? "" : String(v)} className="tabular" />;
    default:
      return <Input id={id} name={f.name} type={f.type} required={f.required} placeholder={f.placeholder} dir={f.dir ?? (f.type === "time" || f.type === "email" ? "ltr" : undefined)} defaultValue={v == null ? "" : String(v).slice(0, f.type === "time" ? 5 : undefined)} />;
  }
}

export function FormFields({ fields, values }: { fields: Field[]; values: Values }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) =>
        f.type === "hidden" ? <FieldInput key={f.name} f={f} v={values[f.name]} /> : (
          <div key={f.name} className={cn("space-y-2", (f.span === 2 || f.type === "checks" || f.type === "textarea") && "sm:col-span-2")}>
            <Label htmlFor={`f-${f.name}`}>{f.label}{"required" in f && f.required ? <span className="text-destructive"> *</span> : null}</Label>
            <FieldInput f={f} v={values[f.name]} />
            {"hint" in f && f.hint && f.type !== "switch" ? <p className="text-xs text-muted-foreground">{f.hint}</p> : null}
          </div>
        ))}
    </div>
  );
}

/**
 * يرسل النموذج إلى Server Action دون أن يفرّغ React 19 الحقول بعد الإرسال
 * (السلوك الافتراضي لـ <form action>)، فلا يفقد المستخدم ما كتبه عند ظهور خطأ.
 */
export function keepValues(formAction: (fd: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  };
}

/** useActionState مع رسالة النجاح/الخطأ وإجراء لاحق داخل الإجراء نفسه (بدل useEffect) */
export function useToastAction(
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>,
  onOk?: (r: ActionResult) => void, fallback = "تم الحفظ",
) {
  return useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await action(prev, fd);
    if (r.error) toast.error(r.error);
    else if (r.ok) { toast.success(r.message ?? fallback); onOk?.(r); }
    return r;
  }, {});
}

/** نافذة إضافة/تعديل عامة تعمل مع Server Action */
export function FormDialog({
  title, description, fields, values = {}, action, trigger, mode = "create", wide,
}: {
  title: string; description?: string; fields: Field[]; values?: Values;
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  trigger?: React.ReactNode; mode?: "create" | "edit"; wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [, formAction, pending] = useToastAction(action, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (mode === "create"
          ? <Button><Plus /> إضافة</Button>
          : <Button variant="ghost" size="icon" aria-label={`تعديل ${title}`} title="تعديل"><Pencil /></Button>)}
      </DialogTrigger>
      <DialogContent title={title} description={description} className={wide ? "max-w-3xl" : "max-w-xl"}>
        {open ? (
          <form method="post" className="space-y-5" onSubmit={keepValues(formAction)}>
            <FormFields fields={fields} values={values} />
            <div className="flex gap-2">
              <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Save />} حفظ</Button>
            </div>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** زر حذف مع تأكيد */
export function DeleteButton({ action, confirmText, label = "حذف" }: {
  action: () => Promise<ActionResult>; confirmText: string; label?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} disabled={pending}
      className="text-destructive hover:bg-destructive/10"
      onClick={() => {
        if (!confirm(confirmText)) return;
        start(async () => {
          const r = await action();
          if (r.error) toast.error(r.error); else toast.success(r.message ?? "تم الحذف");
        });
      }}>
      {pending ? <Loader2 className="animate-spin" /> : <Trash2 />}
    </Button>
  );
}

/** تنفيذ إجراء فوري (بدون نموذج) مع رسالة */
export function useRunAction() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>, after?: () => void) => start(async () => {
    const r = await fn();
    if (r.error) toast.error(r.error);
    else { if (r.message) toast.success(r.message); after?.(); }
  });
  return { pending, run };
}
