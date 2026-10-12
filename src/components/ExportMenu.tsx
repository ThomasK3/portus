"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export interface ExportPeriod {
  value: string; // "now" | "YYYY-MM"
  label: string;
}

const btn =
  "rounded-lg border border-border px-3 py-1.5 text-sm text-muted transition-colors hover:bg-card-hover hover:text-fg";

// Per-class statement export: pick a period (current snapshot or a past month),
// then download CSV (server route) or open the printable statement for "Save as
// PDF". With `navigate`, changing the period reloads the statement page itself.
export function ExportMenu({
  cls,
  periods,
  selected = "now",
  navigate = false,
}: {
  cls: string;
  periods: ExportPeriod[];
  selected?: string;
  navigate?: boolean;
}) {
  const router = useRouter();
  const [period, setPeriod] = useState(selected);
  const q = `m=${encodeURIComponent(period)}`;

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <select
        value={period}
        onChange={(e) => {
          setPeriod(e.target.value);
          if (navigate) router.replace(`/export/${cls}?m=${encodeURIComponent(e.target.value)}`);
        }}
        className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm text-fg"
        aria-label="Období exportu"
      >
        {periods.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>
      <a href={`/api/export/${cls}?${q}`} download className={btn}>
        ↓ CSV
      </a>
      {!navigate && (
        <a href={`/export/${cls}?${q}&print=1`} target="_blank" rel="noopener" className={btn}>
          ↓ PDF
        </a>
      )}
    </div>
  );
}
