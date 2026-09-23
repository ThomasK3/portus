"use client";

import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { fmtMoney } from "@/lib/format";
import { usePrivacy, MASK } from "@/lib/usePrivacy";

export interface AllocationSlice {
  name: string;
  value: number;
}

const COLORS = ["#6366F1", "#22C55E", "#F59E0B", "#06B6D4", "#EC4899", "#8B5CF6"];

export function AllocationPie({ data }: { data: AllocationSlice[] }) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const privacy = usePrivacy();

  const nonEmpty = data.filter((d) => d.value > 0);
  if (nonEmpty.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-muted">
        Žádná data k alokaci.
      </div>
    );
  }

  // Stable color per slice name (toggling doesn't recolor).
  const colorOf = (name: string) => COLORS[nonEmpty.findIndex((d) => d.name === name) % COLORS.length];
  const visible = nonEmpty.filter((d) => !hidden.has(d.name));
  const total = visible.reduce((s, d) => s + d.value, 0);

  const toggle = (name: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <ResponsiveContainer width={180} height={180}>
        <PieChart>
          <Pie data={visible} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2} stroke="none" isAnimationActive={false}>
            {visible.map((d) => (
              <Cell key={d.name} fill={colorOf(d.name)} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8 }}
            formatter={(v: unknown) => (privacy ? MASK : fmtMoney(Number(v)))}
          />
        </PieChart>
      </ResponsiveContainer>
      <ul className="flex-1 space-y-2">
        {nonEmpty.map((d) => {
          const off = hidden.has(d.name);
          return (
            <li key={d.name}>
              <button
                onClick={() => toggle(d.name)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-1.5 py-0.5 text-sm transition-opacity hover:bg-card-hover ${
                  off ? "opacity-40" : ""
                }`}
                title={off ? "Zapnout" : "Vypnout"}
              >
                <span className="flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: colorOf(d.name) }} />
                  <span className={off ? "line-through" : ""}>{d.name}</span>
                </span>
                <span className="tnum text-muted">
                  {off || total === 0 ? "—" : `${((d.value / total) * 100).toFixed(1)} %`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
