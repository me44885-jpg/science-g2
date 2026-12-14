"use client";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** توزيع درجات عدالة المعلمين على فئات */
export function FairnessChart({ scores }: { scores: number[] }) {
  const buckets = [
    { range: "أقل من 60", min: 0, max: 60, color: "#dc2626" },
    { range: "60–70", min: 60, max: 70, color: "#e8400c" },
    { range: "70–80", min: 70, max: 80, color: "#f4b400" },
    { range: "80–90", min: 80, max: 90, color: "#4caf8f" },
    { range: "90–100", min: 90, max: 101, color: "#00876d" },
  ].map((b) => ({ ...b, count: scores.filter((s) => s >= b.min && s < b.max).length }));
  return (
    <div className="h-60 w-full" dir="ltr">
      <ResponsiveContainer>
        <BarChart data={buckets} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e5e9f2" />
          <XAxis dataKey="range" tickLine={false} axisLine={false} fontSize={12} reversed />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} orientation="right" />
          <Tooltip cursor={{ fill: "#eef2f7" }} formatter={(v) => [`${v} معلم`, "العدد"]} labelFormatter={(l) => `درجة العدالة ${l}`}
            contentStyle={{ direction: "rtl", borderRadius: 8, fontFamily: "inherit" }} />
          <Bar isAnimationActive={false} dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {buckets.map((b) => <Cell key={b.range} fill={b.color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
