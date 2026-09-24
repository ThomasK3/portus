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
import { CASHFLOW_SERIES as SERIES, type MonthCashflow } from "@/lib/cashflow";

// "2026-03" → "3/26"
const shortMonth = (m: string) => {
  const [y, mo] = m.split("-");
  return `${Number(mo)}/${y.slice(2)}`;
};

// Stacked monthly income by source. Past months solid, projected months faded.
export function CashflowChart({ data, avg }: { data: MonthCashflow[]; avg?: number }) {
  const hidden = usePrivacy();
  if (data.length === 0 || data.every((d) => d.total === 0)) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-muted">
        Zatím žádný zaznamenaný příjem.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 4 }}>
        <XAxis
          dataKey="month"
          tickFormatter={shortMonth}
          tick={{ fill: "var(--color-muted)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          minTickGap={12}
        />
        <YAxis
          tickFormatter={(v) => (hidden ? MASK : fmtCompact(v))}
          tick={{ fill: "var(--color-muted)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          width={44}
        />
        <Tooltip
          cursor={{ fill: "rgba(255,255,255,0.04)" }}
          contentStyle={{
            background: "var(--color-card)",
            border: "1px solid var(--color-border)",
            borderRadius: 8,
          }}
          labelFormatter={(m) => shortMonth(String(m))}
          formatter={(v: unknown, name: unknown) => [
            hidden ? MASK : fmtMoney(Number(v)),
            SERIES.find((s) => s.key === name)?.label ?? String(name),
          ]}
        />
        {avg != null && avg > 0 && (
          <ReferenceLine
            y={avg}
            stroke="var(--color-fg)"
            strokeDasharray="4 3"
            strokeOpacity={0.6}
            label={{
              value: hidden ? "Ø" : `Ø ${fmtCompact(avg)}`,
              position: "insideTopRight",
              fill: "var(--color-muted)",
              fontSize: 11,
            }}
          />
        )}
        {SERIES.map((s, si) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            stackId="cf"
            fill={s.color}
            radius={si === SERIES.length - 1 ? [3, 3, 0, 0] : undefined}
            isAnimationActive={false}
          >
            {data.map((d, i) => (
              <Cell key={i} fillOpacity={d.future ? 0.35 : 1} />
            ))}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
