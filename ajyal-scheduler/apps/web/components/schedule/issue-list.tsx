import { AlertOctagon, AlertTriangle, Info, Lightbulb } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SEVERITY } from "@/lib/labels";

export type Issue = { severity: "hard" | "soft" | "info"; code: string; message: string; suggestion?: string | null; details?: unknown };

const ICON = { hard: AlertOctagon, soft: AlertTriangle, info: Info };

/** قائمة الملاحظات مرتبة: الإلزامية ثم التفضيلية ثم المعلومات، مع الاقتراح تحت كل مشكلة */
export function IssueList({ issues, limit }: { issues: Issue[]; limit?: number }) {
  const order = { hard: 0, soft: 1, info: 2 };
  const sorted = [...issues].sort((a, b) => order[a.severity] - order[b.severity]);
  const shown = limit ? sorted.slice(0, limit) : sorted;
  if (!issues.length) return <p className="p-4 text-sm text-muted-foreground">لا توجد ملاحظات.</p>;
  return (
    <ul className="divide-y">
      {shown.map((i, k) => {
        const Icon = ICON[i.severity];
        const sev = SEVERITY[i.severity];
        return (
          <li key={k} className="flex gap-3 p-3 text-sm">
            <Icon className={i.severity === "hard" ? "mt-0.5 size-4 shrink-0 text-destructive" : i.severity === "soft" ? "mt-0.5 size-4 shrink-0 text-amber-600" : "mt-0.5 size-4 shrink-0 text-muted-foreground"} />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={sev.variant}>{sev.label}</Badge>
                <span className="font-medium">{i.message}</span>
              </div>
              {i.suggestion ? (
                <p className="flex items-start gap-1 text-muted-foreground"><Lightbulb className="mt-0.5 size-3.5 shrink-0 text-brand-orange" /> {i.suggestion}</p>
              ) : null}
            </div>
          </li>
        );
      })}
      {limit && sorted.length > limit ? <li className="p-3 text-xs text-muted-foreground">و{sorted.length - limit} ملاحظة أخرى…</li> : null}
    </ul>
  );
}
