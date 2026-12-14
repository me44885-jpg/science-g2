"use client";
import { useEffect } from "react";
import { Printer, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintBar({ count, label, auto }: { count: number; label: string; auto?: boolean }) {
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, [auto]);
  return (
    <div className="no-print sticky top-2 z-10 mx-auto mb-4 flex max-w-[297mm] items-center justify-between gap-3 rounded-xl border bg-card/95 px-4 py-2 shadow-sm backdrop-blur">
      <div className="text-sm"><b className="text-navy">{label}</b> <span className="text-muted-foreground">— {count} ورقة · A4 أفقي</span></div>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => window.print()}><Printer /> طباعة / حفظ PDF</Button>
        <Button size="sm" variant="ghost" onClick={() => window.close()} aria-label="إغلاق"><X /></Button>
      </div>
    </div>
  );
}
