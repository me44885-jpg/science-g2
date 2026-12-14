"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { FileUp,
  BookOpen, CalendarDays, Clock, DoorOpen, FileSpreadsheet, GitBranch, History, LayoutDashboard,
  CalendarRange, Menu, Scale, School, Settings, ShieldCheck, Sparkles, UserCog, Users, X,
} from "lucide-react";
import { CURRENT_PHASE, NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";

const ICONS = { CalendarRange, FileUp, BookOpen, CalendarDays, Clock, DoorOpen, FileSpreadsheet, GitBranch, History, LayoutDashboard,
  Scale, School, Settings, ShieldCheck, Sparkles, UserCog, Users } as const;

export function Sidebar({ role, schoolName, logo }: { role: string; schoolName: string; logo: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((i) => !i.roles || i.roles.includes(role));
  const groups = [...new Set(items.map((i) => i.group))];

  const nav = (
    <nav className="flex flex-col gap-5 p-4">
      {groups.map((g) => (
        <div key={g} className="space-y-1">
          <p className="px-3 text-xs font-medium text-white/50">{g}</p>
          {items.filter((i) => i.group === g).map((i) => {
            const Icon = ICONS[i.icon as keyof typeof ICONS];
            const active = i.href === "/" ? pathname === "/" : pathname === i.href ||
              (pathname.startsWith(i.href + "/") && !items.some((o) => o.href !== i.href && o.href.startsWith(i.href) && pathname.startsWith(o.href)));
            const soon = i.phase > CURRENT_PHASE;
            return (
              <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
                className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                  active ? "bg-white text-navy font-semibold shadow" : "text-white/85 hover:bg-white/10")}>
                <Icon className="size-4 shrink-0" />
                <span className="flex-1">{i.label}</span>
                {soon ? <span className="rounded bg-white/10 px-1.5 text-[10px] text-white/60">م{i.phase}</span> : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-3 border-b border-white/10 p-4">
      <div className="rounded-lg bg-white p-1"><Image src={logo} alt="" width={40} height={40} unoptimized /></div>
      <div className="min-w-0">
        <p className="truncate font-bold text-white">جدول أجيال المواهب</p>
        <p className="truncate text-xs text-white/60">{schoolName}</p>
      </div>
    </div>
  );

  return (
    <>
      <button className="no-print fixed right-3 top-3 z-40 rounded-lg bg-navy p-2 text-white lg:hidden"
        onClick={() => setOpen(true)} aria-label="فتح القائمة"><Menu className="size-5" /></button>
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto bg-navy lg:block">
        {brand}{nav}
      </aside>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute right-0 top-0 h-full w-72 overflow-y-auto bg-navy">
            <button className="absolute left-3 top-4 text-white" onClick={() => setOpen(false)} aria-label="إغلاق"><X /></button>
            {brand}{nav}
          </aside>
        </div>
      ) : null}
    </>
  );
}
