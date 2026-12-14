"use client";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type LoadBucket = { range: string; count: number };

export function LoadChart({ data, target }: { data: LoadBucket[]; target?: string }) {
  return (
    <div className="h-64 w-full" dir="ltr">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e5e9f2" />
          <XAxis dataKey="range" tickLine={false} axisLine={false} fontSize={12} reversed />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} orientation="right" />
          <Tooltip cursor={{ fill: "#eef2f7" }}
            formatter={(v) => [`${v} معلم`, "العدد"]} labelFormatter={(l) => `نصاب ${l} حصة`}
            contentStyle={{ direction: "rtl", borderRadius: 8, fontFamily: "inherit" }} />
          {target ? <ReferenceLine x={target} stroke="#e8400c" strokeDasharray="4 4" /> : null}
          <Bar isAnimationActive={false} dataKey="count" fill="#00876d" radius={[6, 6, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
