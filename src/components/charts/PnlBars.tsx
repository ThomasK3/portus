"use client";

import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtMoney, fmtCompact } from "@/lib/format";
import { usePrivacy, MASK } from "@/lib/usePrivacy";

export interface PnlBar {
  symbol: string;
  pnl: number; // CZK
}

// Horizontal P/L per position — green gains, red losses (spec §7 colors), with a
// vertical reference line at the average P/L across shown positions.
export function PnlBars({ data }: { data: PnlBar[] }) {
  const hidden = usePrivacy();
  if (data.length === 0) {
    return <div className="flex h-40 items-center justify-center text-sm text-muted">Žádná data.</div>;
  }
  const height = Math.max(160, data.length * 28);
  const avg = data.reduce((s, d) => s + d.pnl, 0) / data.length;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }}>
        <XAxis
          type="number"
          tickFormatter={(v) => (hidden ? MASK : fmtCompact(v))}
          tick={{ fill: "var(--color-muted)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="symbol"
          width={56}
          tick={{ fill: "var(--color-muted)", fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          cursor={{ fill: "rgba(255,255,255,0.04)" }}
          contentStyle={{
            background: "var(--color-card)",
            border: "1px solid var(--color-border)",
            borderRadius: 8,
          }}
          formatter={(v: unknown) => [hidden ? MASK : fmtMoney(Number(v)), "P/L"]}
        />
        <ReferenceLine
          x={avg}
          stroke="var(--color-fg)"
          strokeDasharray="4 3"
          strokeOpacity={0.7}
          label={{
            value: hidden ? "Ø" : `Ø ${fmtCompact(avg)}`,
            position: "top",
            fill: "var(--color-muted)",
            fontSize: 11,
          }}
        />
        <Bar dataKey="pnl" radius={[0, 4, 4, 0]}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.pnl >= 0 ? "var(--color-up)" : "var(--color-down)"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
