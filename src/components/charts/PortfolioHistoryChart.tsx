"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtCompact, fmtMoney, fmtDate, fmtPct } from "@/lib/format";
import { usePrivacy, MASK } from "@/lib/usePrivacy";
import { addAnnotation, deleteAnnotation } from "@/app/(app)/annotation-actions";
import type { HistoryPoint } from "@/lib/history";
import type { ChartAnnotation } from "@/lib/types";

const SERIES = [
  { key: "t212", label: "Trading 212", color: "#6366F1" },
  { key: "crypto", label: "Krypto", color: "#22C55E" },
  { key: "metals", label: "Kovy", color: "#06B6D4" },
  { key: "fingood", label: "Fingood", color: "#F59E0B" },
  { key: "realEstate", label: "Nemovitosti", color: "#EC4899" },
] as const;

const TOTAL = { key: "total", label: "Celkem", color: "#F8FAFC" } as const;

const ANNOTATION_COLOR = "#E5E7EB"; // neutral light — not tied to any asset color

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

const trunc = (s: string, n = 28) => (s.length > n ? `${s.slice(0, n)}…` : s);
const toDate = (ts: number) => new Date(ts).toISOString().slice(0, 10);

// Meteorological seasons (subtle greyscale background bands).
function seasonOf(month: number): { name: string; color: string } {
  if ([11, 0, 1].includes(month)) return { name: "Zima", color: "#94A3B8" };
  if ([2, 3, 4].includes(month)) return { name: "Jaro", color: "#64748B" };
  if ([5, 6, 7].includes(month)) return { name: "Léto", color: "#475569" };
  return { name: "Podzim", color: "#334155" };
}
function seasonBands(minTs: number, maxTs: number) {
  const start = new Date(minTs);
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  while (![2, 5, 8, 11].includes(start.getMonth())) start.setMonth(start.getMonth() - 1);
  const bands: { x1: number; x2: number; name: string; color: string }[] = [];
  const cur = new Date(start);
  while (cur.getTime() < maxTs) {
    const next = new Date(cur);
    next.setMonth(next.getMonth() + 3);
    bands.push({ x1: cur.getTime(), x2: next.getTime(), ...seasonOf(cur.getMonth()) });
    cur.setMonth(cur.getMonth() + 3);
  }
  return bands;
}

interface Row extends HistoryPoint {
  ts: number;
  total: number;
}

export function PortfolioHistoryChart({
  data,
  annotations = [],
  demo = false,
}: {
  data: HistoryPoint[];
  annotations?: ChartAnnotation[];
  demo?: boolean;
}) {
  const router = useRouter();
  const privacy = usePrivacy();
  const [range, setRange] = useState<Range>("all");
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragEnd, setDragEnd] = useState<number | null>(null);
  const [dragMode, setDragMode] = useState<"measure" | "annotate" | null>(null);
  const [measure, setMeasure] = useState<{ from: number; to: number } | null>(null);
  const [prompt, setPrompt] = useState<{ from: number; to: number } | null>(null);
  const [note, setNote] = useState("");
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const toggleHidden = (key: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const chartData = useMemo<Row[]>(() => {
    const min = cutoff(range);
    return data
      .filter((d) => new Date(d.date).getTime() >= min)
      .map((d) => ({
        ...d,
        ts: new Date(d.date).getTime(),
        total: (d.t212 ?? 0) + (d.crypto ?? 0) + (d.fingood ?? 0) + (d.metals ?? 0) + (d.realEstate ?? 0),
      }));
  }, [data, range]);

  // % change of the total portfolio across the currently visible range.
  const periodPct = useMemo(() => {
    if (chartData.length < 2) return null;
    const a = chartData[0].total;
    const b = chartData[chartData.length - 1].total;
    return a > 0 ? ((b - a) / a) * 100 : null;
  }, [chartData]);

  const seasons = useMemo(() => {
    if (chartData.length === 0) return [];
    return seasonBands(chartData[0].ts, chartData[chartData.length - 1].ts);
  }, [chartData]);

  // Stack biggest asset at the bottom (by latest value), so bands read by size.
  const orderedSeries = useMemo(() => {
    const last = chartData[chartData.length - 1];
    if (!last) return [...SERIES];
    return [...SERIES].sort((a, b) => (last[b.key] ?? 0) - (last[a.key] ?? 0));
  }, [chartData]);

  const anns = useMemo(
    () =>
      annotations.map((a) => ({
        id: a.id,
        note: a.note,
        startTs: new Date(a.start_date).getTime(),
        endTs: a.end_date ? new Date(a.end_date).getTime() : null,
      })),
    [annotations],
  );

  const totalAt = (ts: number): number => {
    if (chartData.length === 0) return 0;
    let best = chartData[0];
    for (const r of chartData) if (Math.abs(r.ts - ts) < Math.abs(best.ts - ts)) best = r;
    return best.total;
  };

  function onDown(state: { activeLabel?: string | number } | null, e: React.MouseEvent) {
    if (state?.activeLabel == null) return;
    const ts = Number(state.activeLabel);
    setMeasure(null);
    setPrompt(null);
    setDragStart(ts);
    setDragEnd(ts);
    setDragMode(e.button === 2 ? "annotate" : "measure");
  }
  function onMove(state: { activeLabel?: string | number } | null) {
    if (dragStart == null || state?.activeLabel == null) return;
    setDragEnd(Number(state.activeLabel));
  }
  function onUp() {
    if (dragStart == null || dragEnd == null) return setDragStart(null);
    const from = Math.min(dragStart, dragEnd);
    const to = Math.max(dragStart, dragEnd);
    if (dragMode === "annotate") {
      setPrompt({ from, to });
      setNote("");
    } else if (to > from) {
      setMeasure({ from, to });
    }
    setDragStart(null);
    setDragEnd(null);
    setDragMode(null);
  }

  async function saveNote() {
    if (!prompt || !note.trim()) return;
    if (demo) {
      setPrompt(null);
      setNote("");
      return;
    }
    const fd = new FormData();
    fd.set("start_date", toDate(prompt.from));
    if (prompt.to > prompt.from) fd.set("end_date", toDate(prompt.to));
    fd.set("note", note.trim());
    await addAnnotation(fd);
    setPrompt(null);
    setNote("");
    router.refresh();
  }

  const measureInfo = measure
    ? {
        days: Math.round((measure.to - measure.from) / 864e5),
        pct: (() => {
          const a = totalAt(measure.from);
          const b = totalAt(measure.to);
          return a > 0 ? ((b - a) / a) * 100 : null;
        })(),
      }
    : null;

  return (
    <div className="relative select-none" onContextMenu={(e) => e.preventDefault()}>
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
        {periodPct != null && (
          <span className="ml-2 flex items-center gap-1 text-xs">
            <span className="text-muted">za období</span>
            <span className="tnum font-medium" style={{ color: periodPct >= 0 ? "var(--color-up)" : "var(--color-down)" }}>
              {fmtPct(periodPct)}
            </span>
          </span>
        )}

        <span className="ml-auto text-[11px] text-muted">táhni levým = změřit · pravým = poznámka</span>
      </div>

      {measureInfo && (
        <div className="absolute right-2 top-10 z-10 rounded-lg border border-border bg-card px-3 py-2 text-xs">
          <div className="tnum">{measureInfo.days} dní</div>
          <div className="tnum" style={{ color: (measureInfo.pct ?? 0) >= 0 ? "var(--color-up)" : "var(--color-down)" }}>
            {measureInfo.pct == null ? "—" : fmtPct(measureInfo.pct)}
          </div>
          <button className="mt-1 text-[10px] text-muted hover:text-fg" onClick={() => setMeasure(null)}>zavřít</button>
        </div>
      )}

      {prompt && (
        <div className="absolute left-1/2 top-10 z-10 w-64 -translate-x-1/2 rounded-lg border border-border bg-card p-3 shadow-lg">
          <div className="mb-1 text-xs text-muted">
            {fmtDate(new Date(prompt.from))}
            {prompt.to > prompt.from ? ` – ${fmtDate(new Date(prompt.to))}` : ""}
          </div>
          <input
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveNote()}
            placeholder="Poznámka k období"
            className="w-full rounded-lg border border-border bg-bg px-2 py-1.5 text-sm outline-none focus:border-accent"
          />
          <div className="mt-2 flex gap-2">
            <button onClick={saveNote} className="flex-1 rounded-lg bg-accent px-2 py-1 text-xs font-medium text-white">Uložit</button>
            <button onClick={() => setPrompt(null)} className="rounded-lg border border-border px-2 py-1 text-xs text-muted">Zrušit</button>
          </div>
        </div>
      )}

      {chartData.length === 0 ? (
        <div className="flex h-64 items-center justify-center text-center text-sm text-muted">
          Zatím žádná data. Hodnota se objeví po prvním syncu.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData} margin={{ top: 16, right: 8, bottom: 0, left: 8 }}
            onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp}>
            {/* subtle seasonal bands (behind everything) */}
            {seasons.map((b, i) => (
              <ReferenceArea key={`s-${i}`} x1={b.x1} x2={b.x2} fill={b.color} fillOpacity={0.05}
                ifOverflow="hidden"
                label={{ value: b.name, position: "insideBottom", fill: "var(--color-muted)", fontSize: 9 }} />
            ))}

            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="ts" type="number" scale="time" domain={["dataMin", "dataMax"]}
              tick={{ fill: "var(--color-muted)", fontSize: 12 }} tickFormatter={(v) => fmtDate(new Date(v))}
              axisLine={false} tickLine={false} minTickGap={40} />
            <YAxis tick={{ fill: "var(--color-muted)", fontSize: 12 }} tickFormatter={(v) => (privacy ? MASK : fmtCompact(v))}
              axisLine={false} tickLine={false} width={52} />
            <Tooltip
              contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8 }}
              labelFormatter={(v) => fmtDate(new Date(v as number))}
              formatter={(v: unknown, name: unknown) => [privacy ? MASK : fmtMoney(Number(v)), name === "total" ? "Celkem" : SERIES.find((s) => s.key === name)?.label ?? String(name)]} />

            {/* persisted annotations — bands only; text lives in the chips below
                to avoid overlapping/unreadable labels on the chart */}
            {anns.map((a) =>
              a.endTs ? (
                <ReferenceArea key={a.id} x1={a.startTs} x2={a.endTs} fill={ANNOTATION_COLOR} fillOpacity={0.12}
                  stroke={ANNOTATION_COLOR} strokeOpacity={0.5} />
              ) : (
                <ReferenceLine key={a.id} x={a.startTs} stroke={ANNOTATION_COLOR} strokeDasharray="3 3" />
              ),
            )}

            {/* live drag / measurement */}
            {dragStart != null && dragEnd != null && dragStart !== dragEnd && (
              <ReferenceArea x1={Math.min(dragStart, dragEnd)} x2={Math.max(dragStart, dragEnd)} fill="var(--color-fg)" fillOpacity={0.08} />
            )}
            {measure && (
              <ReferenceArea x1={measure.from} x2={measure.to} fill="var(--color-fg)" fillOpacity={0.08} stroke="var(--color-muted)" strokeOpacity={0.4} />
            )}

            {orderedSeries
              .filter((s) => !hidden.has(s.key))
              .map((s) => (
                <Line key={s.key} type="monotone" dataKey={s.key} name={s.key}
                  stroke={s.color} strokeWidth={2} dot={false} connectNulls={false}
                  isAnimationActive={false} />
              ))}
            {!hidden.has("total") && (
              <Line type="monotone" dataKey="total" name="total" stroke={TOTAL.color}
                strokeWidth={2.5} dot={false} isAnimationActive={false} />
            )}
          </LineChart>
        </ResponsiveContainer>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {[TOTAL, ...SERIES].map((s) => {
          const off = hidden.has(s.key);
          return (
            <button
              key={s.key}
              onClick={() => toggleHidden(s.key)}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs transition-opacity hover:bg-card-hover ${
                off ? "opacity-40" : ""
              }`}
              title={off ? "Zapnout" : "Vypnout"}
            >
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
              <span className={off ? "text-muted line-through" : "text-muted"}>{s.label}</span>
            </button>
          );
        })}
      </div>

      {annotations.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {annotations.map((a) => (
            <li key={a.id} className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
              style={{ borderColor: ANNOTATION_COLOR, color: "var(--color-muted)" }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: ANNOTATION_COLOR }} />
              {fmtDate(a.start_date)}{a.end_date ? `–${fmtDate(a.end_date)}` : ""}: {trunc(a.note, 32)}
              {!demo && (
                <form action={deleteAnnotation}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className="ml-1 hover:text-[var(--color-down)]" aria-label="Smazat">✕</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
