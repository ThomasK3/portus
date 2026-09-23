"use client";

export interface ExportRow {
  symbol: string;
  quantity: number;
  avgCost: number;
  currency: string;
  currentPrice: number | null;
  valueCzk: number | null;
  gainCzk: number | null;
  gainPct: number | null;
  since: string | null;
}

const dec = (v: number | null, d = 2) => (v == null ? "" : v.toFixed(d).replace(".", ","));
const csvDate = (s: string | null) => (s ? new Date(s).toLocaleDateString("cs-CZ") : "");

// Export currently-open T212 positions to CSV (Czech Excel: ; separator, comma
// decimals, UTF-8 BOM). Open positions only — no closed positions or history.
export function ExportPositionsButton({ rows }: { rows: ExportRow[] }) {
  function download() {
    const headers = [
      "Symbol",
      "Množství",
      "Ø nákup",
      "Měna",
      "Aktuální cena",
      "Hodnota (CZK)",
      "Zisk (CZK)",
      "Zisk (%)",
      "Drženo od",
    ];
    const lines = rows.map((r) =>
      [
        r.symbol,
        dec(r.quantity, 6),
        dec(r.avgCost),
        r.currency,
        dec(r.currentPrice),
        dec(r.valueCzk),
        dec(r.gainCzk),
        dec(r.gainPct),
        csvDate(r.since),
      ].join(";"),
    );
    const csv = "﻿" + [headers.join(";"), ...lines].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `portus-t212-pozice-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <button
      onClick={download}
      disabled={rows.length === 0}
      className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:bg-card-hover hover:text-fg disabled:opacity-50"
    >
      ↓ Export PFT (CSV)
    </button>
  );
}
