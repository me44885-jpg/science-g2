"use client";
import { useActionState, useTransition } from "react";
import { CalendarPlus, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import type { ActionResult } from "@/lib/actions";
import { createYear, setCurrentYear } from "./actions";

type Year = { id: string; name: string };

export function NewYearForm({ years, currentId }: { years: Year[]; currentId: string | null }) {
  const [state, action, pending] = useActionState(async (s: ActionResult, fd: FormData) => {
    const r = await createYear(s, fd);
    if (r.error) toast.error(r.error); else toast.success(r.message);
    return r;
  }, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2" data-testid="new-year">
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="name">اسم العام الدراسي</Label>
        <Input id="name" name="name" placeholder="1448/1449هـ" required defaultValue={state.ok ? "" : undefined} />
      </div>
      <div className="space-y-1.5"><Label htmlFor="starts_on">بداية العام</Label><Input id="starts_on" name="starts_on" type="date" required /></div>
      <div className="space-y-1.5"><Label htmlFor="ends_on">نهاية العام</Label><Input id="ends_on" name="ends_on" type="date" required /></div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="copy_from">نسخ هيكل عام سابق</Label>
        <NativeSelect id="copy_from" name="copy_from" defaultValue={currentId ?? ""}>
          <option value="">لا، عام فارغ (القواعد الافتراضية فقط)</option>
          {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">
          يُنسخ: المراحل وأيام الدوام وأوقات الحصص والمواد والفصول والأنصبة وقواعد الجدولة والمناوبات وروابط المعلمين.
          لا تُنسخ الجداول؛ تبقى في عامها كما هي. المعلمون مسجلون على مستوى المدرسة فلا يتكررون.
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="make_current" defaultChecked className="size-4 accent-primary" /> اجعله العام الحالي
      </label>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <CalendarPlus />} إنشاء العام</Button>
      </div>
    </form>
  );
}

export function MakeCurrentButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="outline" disabled={pending} data-make-current={name} onClick={() => {
      if (!confirm(`ستعمل كل الصفحات على العام «${name}». متابعة؟`)) return;
      start(async () => {
        const r = await setCurrentYear(id);
        if (r.error) toast.error(r.error); else toast.success(r.message);
      });
    }}>
      {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} تعيينه حاليًا
    </Button>
  );
}
