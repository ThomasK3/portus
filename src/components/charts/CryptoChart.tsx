"use client";

import { useMemo, useState } from "react";
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtCompact, fmtMoney, fmtNumber, fmtDate } from "@/lib/format";
import { usePrivacy, MASK } from "@/lib/usePrivacy";

export interface CryptoChartPoint {
  date: string;
  value: number; // your position value (CZK)
  cost: number; // cumulative invested (CZK)
  price?: number; // implied BTC price (CZK / 1 BTC)
}

const VALUE_COLOR = "#F7931A";
const COST_COLOR = "#94A3B8";
const PRICE_COLOR = "#64748B";
const BUY_COLOR = "var(--color-up)";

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

const AXIS_W = 56;
const MARGIN = { top: 6, right: 10, bottom: 0, left: 6 };

export function CryptoChart({
  data,
  buyMarkers,
  currentValue,
  currentPrice,
}: {
  data: CryptoChartPoint[];
  buyMarkers: { date: string; price: number }[];
  currentValue?: number;
  currentPrice?: number;
}) {
  const [range, setRange] = useState<Range>("all");
  const hidden = usePrivacy();

  const merged = useMemo(() => {
    if (data.length === 0) return data;
    const today = new Date().toISOString().slice(0, 10);
    const last = data[data.length - 1];
    const patched: CryptoChartPoint = {
      ...last,
      value: currentValue ?? last.value,
      price: currentPrice ?? last.price,
    };
    return last.date === today ? [...data.slice(0, -1), patched] : [...data, { ...patched, date: today }];
  }, [data, currentValue, currentPrice]);

  const filtered = useMemo(() => {
    const min = cutoff(range);
    return merged
      .filter((d) => new Date(d.date).getTime() >= min)
      .map((d) => ({ ...d, ts: new Date(d.date).getTime() }));
  }, [merged, range]);

  const markerData = useMemo(() => {
    const min = cutoff(range);
    return buyMarkers
      .map((m) => ({ ts: new Date(m.date).getTime(), price: m.price }))
      .filter((m) => m.ts >= min);
  }, [buyMarkers, range]);

  const gainPct = useMemo(() => {
    const last = filtered[filtered.length - 1];
    return last && last.cost > 0 ? ((last.value - last.cost) / last.cost) * 100 : null;
  }, [filtered]);

  const domain: [string, string] = ["dataMin", "dataMax"];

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
            {gainPct.toFixed(1)} % vs. nákupy
          </span>
        )}
      </div>

      {filtered.length < 2 ? (
        <div className="flex h-64 items-center justify-center text-center text-sm text-muted">
          Zatím málo dat. Křivka naroste s denními snapshoty.
        </div>
      ) : (
        <>
          {/* Panel 1 — BTC price + your buys */}
          <div className="mb-0.5 text-[11px] uppercase tracking-wide text-muted">Cena 1 BTC · tvé nákupy</div>
          <ResponsiveContainer width="100%" height={150}>
            <ComposedChart data={filtered} margin={MARGIN}>
              <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="ts" type="number" scale="time" domain={domain} hide />
              <YAxis
                width={AXIS_W}
                domain={["auto", "auto"]}
                tick={{ fill: "var(--color-muted)", fontSize: 11 }}
                tickFormatter={(v) => fmtCompact(v)}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8 }}
                labelFormatter={(v) => fmtDate(new Date(v as number))}
                formatter={(v: unknown, name: unknown) => [
                  fmtNumber(Number(v)),
                  name === "buy" ? "Nákup" : "Cena 1 BTC",
                ]}
              />
              <Line type="monotone" dataKey="price" name="price" stroke={PRICE_COLOR} strokeWidth={1.5} dot={false} isAnimationActive={false} />
              {markerData.length > 0 && (
                <Scatter data={markerData} dataKey="price" name="buy" fill={BUY_COLOR} isAnimationActive={false} />
              )}
            </ComposedChart>
          </ResponsiveContainer>

          {/* Panel 2 — your position value vs. invested */}
          <div className="mb-0.5 mt-3 text-[11px] uppercase tracking-wide text-muted">Hodnota tvé pozice</div>
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart data={filtered} margin={MARGIN}>
              <defs>
                <linearGradient id="fill-crypto-pos" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={VALUE_COLOR} stopOpacity={0.5} />
                  <stop offset="100%" stopColor={VALUE_COLOR} stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="ts"
                type="number"
                scale="time"
                domain={domain}
                tick={{ fill: "var(--color-muted)", fontSize: 12 }}
                tickFormatter={(v) => fmtDate(new Date(v))}
                axisLine={false}
                tickLine={false}
                minTickGap={40}
              />
              <YAxis
                width={AXIS_W}
                tick={{ fill: "var(--color-muted)", fontSize: 11 }}
                tickFormatter={(v) => (hidden ? MASK : fmtCompact(v))}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8 }}
                labelFormatter={(v) => fmtDate(new Date(v as number))}
                formatter={(v: unknown, name: unknown) => [
                  hidden ? MASK : fmtMoney(Number(v)),
                  name === "cost" ? "Nákupy (zaplaceno)" : "Hodnota",
                ]}
              />
              <Area type="monotone" dataKey="value" name="value" stroke={VALUE_COLOR} strokeWidth={2} fill="url(#fill-crypto-pos)" isAnimationActive={false} />
              <Line type="stepAfter" dataKey="cost" name="cost" stroke={COST_COLOR} strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>

          <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: VALUE_COLOR }} />
              Hodnota pozice
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0 w-4 border-t-2 border-dashed" style={{ borderColor: COST_COLOR }} />
              Nákupy (zaplaceno)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0 w-4 border-t" style={{ borderColor: PRICE_COLOR }} />
              Cena 1 BTC
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: BUY_COLOR }} />
              Nákupy
            </span>
          </div>
        </>
      )}
    </div>
  );
}
