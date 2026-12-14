"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { NativeSelect } from "@/components/ui/input";

export function ClassPicker({ options, value }: { options: { id: string; label: string }[]; value: string }) {
  const router = useRouter(); const sp = useSearchParams();
  return (
    <NativeSelect aria-label="الفصل" className="w-48" value={value} onChange={(e) => {
      const q = new URLSearchParams(sp.toString()); q.set("cls", e.target.value); router.push(`/versions/compare?${q}`, { scroll: false });
    }}>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</NativeSelect>
  );
}
