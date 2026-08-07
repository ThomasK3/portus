"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { fmtMoney } from "@/lib/format";

export interface AllocationSlice {
  name: string;
  value: number;
}

const COLORS = ["#6366F1", "#22C55E", "#F59E0B", "#06B6D4", "#EC4899", "#8B5CF6"];

export function AllocationPie({ data }: { data: AllocationSlice[] }) {
  const nonEmpty = data.filter((d) => d.value > 0);
  if (nonEmpty.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-muted">
        Žádná data k alokaci.
      </div>
    );
  }
  const total = nonEmpty.reduce((s, d) => s + d.value, 0);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <ResponsiveContainer width={180} height={180}>
        <PieChart>
          <Pie
            data={nonEmpty}
            dataKey="value"
            nameKey="name"
            innerRadius={50}
            outerRadius={80}
            paddingAngle={2}
            stroke="none"
          >
            {nonEmpty.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              background: "var(--color-card)",
              border: "1px solid var(--color-border)",
              borderRadius: 8,
            }}
            formatter={(v: unknown) => fmtMoney(Number(v))}
          />
        </PieChart>
      </ResponsiveContainer>
      <ul className="flex-1 space-y-2">
        {nonEmpty.map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ background: COLORS[i % COLORS.length] }}
              />
              {d.name}
            </span>
            <span className="tnum text-muted">
              {((d.value / total) * 100).toFixed(1)} %
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
