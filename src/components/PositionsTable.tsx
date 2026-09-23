"use client";

import { Fragment, useState } from "react";
import { fmtMoney, fmtNumber } from "@/lib/format";
import { ChangeBadge } from "./ui/ChangeBadge";
import { AssetIcon } from "./AssetIcon";
import type { Episode, Movement } from "@/lib/episodes";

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
  logo?: string;
  episodes: Episode[];
}

// vs. current price for a single buy (spec §5).
function pctVsCurrent(price: number, current: number | null): number | null {
  if (current === null || price === 0) return null;
  return ((current - price) / price) * 100;
}

function fmtShort(d: string): string {
  return new Date(d).toLocaleDateString("cs-CZ");
}

export function PositionsTable({ rows }: { rows: PositionRow[] }) {
  const [openPos, setOpenPos] = useState<Set<string>>(new Set());
  const [openEp, setOpenEp] = useState<Set<string>>(new Set());

  if (rows.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-muted">
        Žádné pozice. Spusť sync v Nastavení.
      </div>
    );
  }

  const toggle = (set: Set<string>, key: string, setter: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setter(next);
  };

  const movementRow = (
    symbol: string,
    m: Movement,
    idx: number,
    currency: string,
    currentPrice: number | null,
    indent: string,
    showPct: boolean,
  ) => (
    <tr key={`${symbol}-mv-${idx}`} className="bg-bg/40 text-xs text-muted">
      <td className={`py-1.5 pr-4 ${indent}`}>
        <span style={{ color: m.side === "buy" ? undefined : "var(--color-down)" }}>
          {m.side === "buy" ? "Nákup" : "Prodej"}
        </span>{" "}
        {fmtShort(m.executedAt)}
      </td>
      <td className="py-1.5 pr-4 text-right tnum">{fmtNumber(m.quantity, 4)}</td>
      <td className="py-1.5 pr-4 text-right tnum">
        {fmtNumber(m.price)} {currency}
      </td>
      <td className="py-1.5 pr-4" />
      <td className="py-1.5 pr-4" />
      <td className="py-1.5 pr-4 text-right">
        {showPct && m.side === "buy" ? (
          <ChangeBadge pct={pctVsCurrent(m.price, currentPrice)} />
        ) : null}
      </td>
    </tr>
  );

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
            const isOpen = openPos.has(r.symbol);
            const openEpisode = r.episodes.find((e) => e.open);
            const closedEpisodes = r.episodes.filter((e) => !e.open).reverse();

            return (
              <Fragment key={r.symbol}>
                <tr
                  onClick={() => toggle(openPos, r.symbol, setOpenPos)}
                  className="cursor-pointer border-b border-border/60 hover:bg-card-hover"
                >
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-center gap-2">
                      <span className="text-muted">{isOpen ? "▾" : "▸"}</span>
                      <AssetIcon symbol={r.symbol} src={r.logo} size={20} />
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
                  <td className="sensitive py-3 pr-4 text-right tnum">
                    {r.marketValueCzk !== null ? fmtMoney(r.marketValueCzk) : "—"}
                  </td>
                  <td className="py-3 pr-4 text-right">
                    <ChangeBadge pct={r.unrealizedPctLocal} />
                  </td>
                </tr>

                {isOpen && r.episodes.length === 0 && (
                  <tr className="bg-bg/40 text-xs text-muted">
                    <td colSpan={6} className="py-2 pl-9 pr-4">
                      Historie pohybů zatím není načtená (T212 rate limit).
                    </td>
                  </tr>
                )}

                {/* Current open position — movements listed individually */}
                {isOpen && openEpisode && (
                  <>
                    <tr className="bg-bg/40 text-[10px] uppercase tracking-wide text-muted">
                      <td colSpan={6} className="py-1.5 pl-9 pr-4">
                        Aktuální pozice · od {fmtShort(openEpisode.start)}
                      </td>
                    </tr>
                    {openEpisode.movements
                      .slice()
                      .reverse()
                      .map((m, i) =>
                        movementRow(`${r.symbol}-open`, m, i, r.currency, r.currentPrice, "pl-12", true),
                      )}
                  </>
                )}

                {/* Closed holding periods — collapsible */}
                {isOpen &&
                  closedEpisodes.map((ep, ei) => {
                    const key = `${r.symbol}#${ei}`;
                    const epOpen = openEp.has(key);
                    return (
                      <Fragment key={key}>
                        <tr
                          onClick={() => toggle(openEp, key, setOpenEp)}
                          className="cursor-pointer bg-bg/40 text-xs text-muted hover:bg-card-hover"
                        >
                          <td colSpan={6} className="py-2 pl-9 pr-4">
                            <span className="mr-1">{epOpen ? "▾" : "▸"}</span>
                            Období {fmtShort(ep.start)} – {ep.end ? fmtShort(ep.end) : "?"}
                            <span className="ml-2 text-[10px]">
                              ({ep.movements.length} pohybů, koupeno {fmtNumber(ep.boughtQty, 4)})
                            </span>
                          </td>
                        </tr>
                        {epOpen &&
                          ep.movements
                            .slice()
                            .reverse()
                            .map((m, i) =>
                              movementRow(key, m, i, r.currency, r.currentPrice, "pl-16", false),
                            )}
                      </Fragment>
                    );
                  })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
