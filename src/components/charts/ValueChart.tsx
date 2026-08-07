"use client";

import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtCompact, fmtMoney, fmtDate } from "@/lib/format";

export interface ValuePoint {
  date: string;
  value: number;
}

export function ValueChart({ data }: { data: ValuePoint[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted">
        Zatím žádné snapshoty. Denní snapshot běží přes cron — první bod se objeví
        po prvním spuštění.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <defs>
          <linearGradient id="valueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="date"
          tick={{ fill: "var(--color-muted)", fontSize: 12 }}
          tickFormatter={(d) => fmtDate(d)}
          axisLine={false}
          tickLine={false}
          minTickGap={40}
        />
        <YAxis
          tick={{ fill: "var(--color-muted)", fontSize: 12 }}
          tickFormatter={(v) => fmtCompact(v)}
          axisLine={false}
          tickLine={false}
          width={52}
        />
        <Tooltip
          contentStyle={{
            background: "var(--color-card)",
            border: "1px solid var(--color-border)",
            borderRadius: 8,
            color: "var(--color-fg)",
          }}
          labelFormatter={(d) => fmtDate(d as string)}
          formatter={(v: unknown) => [fmtMoney(Number(v)), "Hodnota"] as [string, string]}
        />
        <Area
          type="monotone"
          dataKey="value"
          stroke="var(--color-accent)"
          strokeWidth={2}
          fill="url(#valueFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
