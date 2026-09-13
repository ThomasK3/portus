"use client";

import { useMemo, useState } from "react";
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtCompact, fmtMoney, fmtDate } from "@/lib/format";

export interface AssetValuePoint {
  date: string;
  value: number; // current market value (CZK)
  cost?: number; // cumulative invested / paid (CZK)
}

const COST_COLOR = "#94A3B8"; // muted slate

type Range = "7d" | "4w" | "6m" | "ytd" | "all";
const RANGES: { key: Range; label: string }[] = [
  { key: "7d", label: "7 dní" },
  { key: "4w", label: "4 týdny" },
  { key: "6m", label: "6 měsíců" },
  { key: "ytd", label: "YTD" },
  { key: "all", label: "Vše" },
];

function cutoff(range: Range): number {
  const now = new Date();
  switch (range) {
    case "7d": return now.getTime() - 7 * 864e5;
    case "4w": return now.getTime() - 28 * 864e5;
    case "6m": return now.getTime() - 183 * 864e5;
    case "ytd": return new Date(now.getFullYear(), 0, 1).getTime();
    case "all": return 0;
  }
}

export function AssetValueChart({
  data,
  color,
  valueLabel = "Aktuální hodnota",
  costLabel,
  currentValue,
}: {
  data: AssetValuePoint[];
  color: string;
  valueLabel?: string;
  costLabel?: string;
  currentValue?: number; // live value → chart ends on it (matches the stat card)
}) {
  const [range, setRange] = useState<Range>("all");

  // End the series on today's live value so the chart lines up with the current
  // stats (snapshots are as of the last daily run, the price has moved since).
  const merged = useMemo(() => {
    if (currentValue == null || data.length === 0) return data;
    const today = new Date().toISOString().slice(0, 10);
    const last = data[data.length - 1];
    if (last.date === today) {
      return [...data.slice(0, -1), { ...last, value: currentValue }];
    }
    return [...data, { date: today, value: currentValue, cost: last.cost }];
  }, [data, currentValue]);

  const showCost = Boolean(costLabel) && merged.some((d) => d.cost != null);
  const gradId = `fill-${color.replace("#", "")}`;

  const filtered = useMemo(() => {
    const min = cutoff(range);
    return merged
      .filter((d) => new Date(d.date).getTime() >= min)
      .map((d) => ({ ...d, ts: new Date(d.date).getTime() }));
  }, [merged, range]);

  const gainPct = useMemo(() => {
    const last = filtered[filtered.length - 1];
    if (!showCost || !last || last.cost == null || last.cost <= 0) return null;
    return ((last.value - last.cost) / last.cost) * 100;
  }, [filtered, showCost]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1">
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange(r.key)}
            className={`rounded-lg px-3 py-1 text-xs transition-colors ${
              range === r.key ? "bg-accent text-white" : "text-muted hover:bg-card-hover"
            }`}
          >
            {r.label}
          </button>
        ))}
        {gainPct != null && (
          <span
            className="tnum ml-2 text-xs font-medium"
            style={{ color: gainPct >= 0 ? "var(--color-up)" : "var(--color-down)" }}
          >
            {gainPct >= 0 ? "+" : ""}
            {gainPct.toFixed(1)} % vs. vloženo
          </span>
        )}
      </div>

      {filtered.length < 2 ? (
        <div className="flex h-64 items-center justify-center text-center text-sm text-muted">
          Zatím málo dat. Křivka naroste s denními snapshoty.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={filtered} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.5} />
                <stop offset="100%" stopColor={color} stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="ts"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tick={{ fill: "var(--color-muted)", fontSize: 12 }}
              tickFormatter={(v) => fmtDate(new Date(v))}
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
              contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8 }}
              labelFormatter={(v) => fmtDate(new Date(v as number))}
              formatter={(v: unknown, name: unknown) => [
                fmtMoney(Number(v)),
                name === "cost" ? costLabel : valueLabel,
              ]}
            />
            <Area
              type="monotone"
              dataKey="value"
              name="value"
              stroke={color}
              strokeWidth={2}
              fill={`url(#${gradId})`}
              isAnimationActive={false}
            />
            {showCost && (
              <Line
                type="stepAfter"
                dataKey="cost"
                name="cost"
                stroke={COST_COLOR}
                strokeWidth={1.5}
                strokeDasharray="4 3"
                dot={false}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      )}

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
          {valueLabel}
        </span>
        {showCost && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0 w-4 border-t-2 border-dashed" style={{ borderColor: COST_COLOR }} />
            {costLabel}
          </span>
        )}
      </div>
    </div>
  );
}
