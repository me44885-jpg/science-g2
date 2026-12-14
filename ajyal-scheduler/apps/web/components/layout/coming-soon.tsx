import { Construction } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "./page-header";

export function ComingSoon({ title, phase, items }: { title: string; phase: number; items: string[] }) {
  return (
    <>
      <PageHeader title={title} />
      <Card className="flex flex-col items-center gap-4 p-10 text-center">
        <div className="grid size-14 place-items-center rounded-2xl bg-brand-yellow/20 text-amber-700"><Construction className="size-7" /></div>
        <div className="space-y-1">
          <p className="text-lg font-semibold">تُنفّذ هذه الصفحة في المرحلة {phase}</p>
          <p className="text-sm text-muted-foreground">البيانات المطلوبة لها موجودة في قاعدة البيانات، والواجهة قيد البناء.</p>
        </div>
        <ul className="grid gap-1 text-sm text-muted-foreground">{items.map((i) => <li key={i}>• {i}</li>)}</ul>
      </Card>
    </>
  );
}
