"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { BookOpenCheck, Building2, CalendarClock, ChevronLeft, ChevronRight, DoorOpen, Loader2, School, ShieldCheck, UserRound, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export const TABS = [
  { key: "school", label: "المدرسة (شامل)", icon: Building2 },
  { key: "stage-classes", label: "العام للفصول", icon: School },
  { key: "stage-teachers", label: "العام للمعلمين", icon: Users },
  { key: "class", label: "الفصل", icon: BookOpenCheck },
  { key: "teacher", label: "المعلم", icon: UserRound },
  { key: "room", label: "الغرف", icon: DoorOpen },
  { key: "duty", label: "المناوبات", icon: ShieldCheck },
  { key: "timing", label: "التوقيت", icon: CalendarClock },
] as const;

type Opt = { id: string; label: string; group?: string };

export function TimetableControls({ versions, stages, items, view, stage, id }: {
  versions: { id: string; label: string }[]; stages: Opt[]; items: Opt[]; view: string; stage?: string; id?: string;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const go = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) if (v) q.set(k, v); else q.delete(k);
    start(() => router.push(`/timetables?${q.toString()}`, { scroll: false }));
  };
  const i = items.findIndex((x) => x.id === id);
  const groups = [...new Set(items.map((x) => x.group ?? ""))];
  const showStage = ["class", "teacher", "stage-classes", "stage-teachers", "duty"].includes(view);
  const showItem = ["class", "teacher", "room"].includes(view);

  return (
    <div className="no-print space-y-3 rounded-2xl border bg-card p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">الإصدار</span>
          <select className="h-9 rounded-lg border bg-card px-2 text-sm" value={sp.get("v") ?? versions[0]?.id ?? ""} onChange={(e) => go({ v: e.target.value, id: undefined })}>
            {versions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
        </label>
        {pending ? <Loader2 className="size-4 animate-spin text-primary" /> : null}
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={view === t.key} onClick={() => go({ view: t.key, id: undefined })}
            className={cn("flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              view === t.key ? "bg-primary text-white shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            <t.icon className="size-4" />{t.label}
          </button>
        ))}
      </div>
      {showStage || showItem ? (
        <div className="flex flex-wrap items-center gap-2">
          {showStage ? (
            <div className="flex gap-1 rounded-lg bg-muted p-1">
              {(view === "class" || view === "teacher" ? [{ id: "", label: "الكل" }, ...stages] : stages).map((s) => (
                <button key={s.id} onClick={() => go({ stage: s.id || undefined, id: undefined })}
                  className={cn("rounded-md px-3 py-1 text-xs font-semibold", (stage ?? "") === s.id || (!stage && view !== "class" && view !== "teacher" && s.id === stages[0]?.id) ? "bg-card text-navy shadow-sm" : "text-muted-foreground")}>
                  {s.label}
                </button>
              ))}
            </div>
          ) : null}
          {showItem && items.length ? (
            <div className="flex items-center gap-1">
              <button aria-label="السابق" className="grid size-9 place-items-center rounded-lg border hover:bg-muted disabled:opacity-40" disabled={i <= 0} onClick={() => go({ id: items[i - 1]?.id })}><ChevronRight className="size-4" /></button>
              <select aria-label="اختيار" className="h-9 min-w-48 rounded-lg border bg-card px-2 text-sm" value={id} onChange={(e) => go({ id: e.target.value })}>
                {groups.map((g) => (
                  <optgroup key={g} label={g || "—"}>
                    {items.filter((x) => (x.group ?? "") === g).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                  </optgroup>
                ))}
              </select>
              <button aria-label="التالي" className="grid size-9 place-items-center rounded-lg border hover:bg-muted disabled:opacity-40" disabled={i < 0 || i >= items.length - 1} onClick={() => go({ id: items[i + 1]?.id })}><ChevronLeft className="size-4" /></button>
              <span className="text-xs text-muted-foreground">{i + 1} / {items.length}</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
