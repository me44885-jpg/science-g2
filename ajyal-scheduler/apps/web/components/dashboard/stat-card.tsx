import Link from "next/link";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({ label, value, hint, icon, tone = "primary", href }: {
  label: string; value: React.ReactNode; hint?: React.ReactNode; icon: React.ReactNode;
  tone?: "primary" | "navy" | "orange" | "yellow" | "destructive" | "success"; href?: string;
}) {
  const toneCls = {
    primary: "bg-primary/10 text-primary", navy: "bg-navy/10 text-navy", orange: "bg-brand-orange/10 text-brand-orange",
    yellow: "bg-brand-yellow/20 text-amber-700", destructive: "bg-destructive/10 text-destructive", success: "bg-success/10 text-success",
  }[tone];
  const body = (
    <Card className={cn("flex items-center gap-4 p-4 transition-shadow", href && "hover:shadow-md")}>
      <div className={cn("grid size-11 shrink-0 place-items-center rounded-xl [&_svg]:size-5", toneCls)}>{icon}</div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="tabular text-2xl font-bold leading-tight">{value}</p>
        {hint ? <p className="truncate text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
