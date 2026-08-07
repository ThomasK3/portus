"use client";

import { Fragment, useState } from "react";
import { fmtMoney, fmtNumber } from "@/lib/format";
import { ChangeBadge } from "./ui/ChangeBadge";

export interface PositionRow {
  symbol: string;
  assetClass: string;
  currency: string;
  openQuantity: number;
  avgCost: number;
  currentPrice: number | null;
  marketValueCzk: number | null;
  unrealizedPctLocal: number | null;
  unrealizedCzk: number | null;
  buys: { quantity: number; price: number; executedAt: string }[];
}

// vs. current price for a single buy lot (spec §5: show each buy and the weighted
// average, both with % difference from the current price).
function pctVsCurrent(price: number, current: number | null): number | null {
  if (current === null || price === 0) return null;
  return ((current - price) / price) * 100;
}

export function PositionsTable({ rows }: { rows: PositionRow[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());

  if (rows.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-muted">
        Žádné pozice. Spusť sync v Nastavení.
      </div>
    );
  }

  const toggle = (s: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
            <th className="py-2 pr-4 font-medium">Symbol</th>
            <th className="py-2 pr-4 text-right font-medium">Množství</th>
            <th className="py-2 pr-4 text-right font-medium">Ø nákup</th>
            <th className="py-2 pr-4 text-right font-medium">Aktuální</th>
            <th className="py-2 pr-4 text-right font-medium">Hodnota (CZK)</th>
            <th className="py-2 pr-4 text-right font-medium">Zisk %</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isOpen = open.has(r.symbol);
            return (
              <Fragment key={r.symbol}>
                <tr
                  onClick={() => toggle(r.symbol)}
                  className="cursor-pointer border-b border-border/60 hover:bg-card-hover"
                >
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-center gap-2">
                      <span className="text-muted">{isOpen ? "▾" : "▸"}</span>
                      <span className="font-medium">{r.symbol}</span>
                      <span className="rounded bg-border/60 px-1.5 py-0.5 text-[10px] uppercase text-muted">
                        {r.assetClass}
                      </span>
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-right tnum">{fmtNumber(r.openQuantity, 4)}</td>
                  <td className="py-3 pr-4 text-right tnum">
                    {fmtNumber(r.avgCost)} {r.currency}
                  </td>
                  <td className="py-3 pr-4 text-right tnum">
                    {r.currentPrice !== null ? `${fmtNumber(r.currentPrice)} ${r.currency}` : "—"}
                  </td>
                  <td className="py-3 pr-4 text-right tnum">
                    {r.marketValueCzk !== null ? fmtMoney(r.marketValueCzk) : "—"}
                  </td>
                  <td className="py-3 pr-4 text-right">
                    <ChangeBadge pct={r.unrealizedPctLocal} />
                  </td>
                </tr>
                {isOpen &&
                  r.buys.map((b, i) => (
                    <tr key={`${r.symbol}-buy-${i}`} className="bg-bg/40 text-xs text-muted">
                      <td className="py-2 pl-9 pr-4">
                        Nákup {new Date(b.executedAt).toLocaleDateString("cs-CZ")}
                      </td>
                      <td className="py-2 pr-4 text-right tnum">{fmtNumber(b.quantity, 4)}</td>
                      <td className="py-2 pr-4 text-right tnum">
                        {fmtNumber(b.price)} {r.currency}
                      </td>
                      <td className="py-2 pr-4" />
                      <td className="py-2 pr-4" />
                      <td className="py-2 pr-4 text-right">
                        <ChangeBadge pct={pctVsCurrent(b.price, r.currentPrice)} />
                      </td>
                    </tr>
                  ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
