import Link from "next/link";
import { cn } from "@/lib/utils";

/** تبويبات المراحل عبر searchParams (?stage=) */
export function StageTabs({ stages, current, base, extra = "" }: {
  stages: { id: string; name: string; color: string }[]; current?: string; base: string; extra?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {stages.map((s) => (
        <Link key={s.id} href={`${base}?stage=${s.id}${extra}`}
          className={cn("flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm",
            s.id === current ? "border-navy bg-navy text-white" : "bg-card hover:bg-muted")}>
          <span className="size-2.5 rounded-full" style={{ background: s.color }} />{s.name}
        </Link>
      ))}
    </div>
  );
}
