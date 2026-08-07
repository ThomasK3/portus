import type { Trade } from "./types";
import { xirr, type CashFlow } from "./xirr";

// Portfolio computation layer (spec §5).
//
// - Weighted-average buy cost per position.
// - FIFO matching on sells → realized P/L; remaining lots → unrealized basis.
// - Kept in the trade's local currency; the caller converts to CZK using the FX
//   rate frozen on each trade (fx_rate_czk) so cost basis doesn't drift.

export interface Lot {
  quantity: number;
  price: number; // per unit, local currency
  fee: number;
  executedAt: string;
  fxRateCzk: number | null;
}

export interface Position {
  symbol: string;
  assetClass: string;
  currency: string;
  source: string;
  openQuantity: number;
  avgCost: number; // weighted avg per unit (local currency), incl. fees
  costBasis: number; // open cost basis, local currency
  costBasisCzk: number; // open cost basis converted at frozen FX
  realizedPnl: number; // local currency
  buys: Lot[]; // all buy lots, for the expandable breakdown
}

/** Weighted average cost incl. fees over a set of buy lots. */
export function weightedAvgCost(lots: Lot[]): number {
  const totalQty = lots.reduce((s, l) => s + l.quantity, 0);
  if (totalQty === 0) return 0;
  const totalCost = lots.reduce((s, l) => s + l.quantity * l.price + l.fee, 0);
  return totalCost / totalQty;
}

/** unrealized % vs. current price (spec §5). */
export function unrealizedPct(currentPrice: number, avgCost: number): number {
  if (avgCost === 0) return 0;
  return ((currentPrice - avgCost) / avgCost) * 100;
}

/**
 * Build positions from a flat list of trades. Trades are grouped by symbol and
 * processed in execution order; sells consume the oldest buy lots (FIFO).
 */
export function buildPositions(trades: Trade[]): Position[] {
  const bySymbol = new Map<string, Trade[]>();
  for (const t of trades) {
    const arr = bySymbol.get(t.symbol) ?? [];
    arr.push(t);
    bySymbol.set(t.symbol, arr);
  }

  const positions: Position[] = [];

  for (const [symbol, symbolTrades] of bySymbol) {
    const ordered = [...symbolTrades].sort(
      (a, b) => new Date(a.executed_at).getTime() - new Date(b.executed_at).getTime(),
    );

    const openLots: Lot[] = [];
    const allBuys: Lot[] = [];
    let realized = 0;

    for (const t of ordered) {
      const lot: Lot = {
        quantity: t.quantity,
        price: t.price,
        fee: t.fee,
        executedAt: t.executed_at,
        fxRateCzk: t.fx_rate_czk,
      };

      if (t.side === "buy") {
        openLots.push({ ...lot });
        allBuys.push({ ...lot });
      } else {
        // FIFO: match against oldest open lots.
        let remaining = t.quantity;
        const sellPrice = t.price;
        while (remaining > 1e-12 && openLots.length > 0) {
          const first = openLots[0];
          const take = Math.min(remaining, first.quantity);
          realized += take * (sellPrice - first.price);
          first.quantity -= take;
          remaining -= take;
          if (first.quantity <= 1e-12) openLots.shift();
        }
        realized -= t.fee;
      }
    }

    const last = ordered[ordered.length - 1];
    const openQuantity = openLots.reduce((s, l) => s + l.quantity, 0);
    const avgCost = weightedAvgCost(openLots);
    const costBasis = openLots.reduce((s, l) => s + l.quantity * l.price + l.fee, 0);
    const costBasisCzk = openLots.reduce(
      (s, l) => s + (l.quantity * l.price + l.fee) * (l.fxRateCzk ?? 1),
      0,
    );

    positions.push({
      symbol,
      assetClass: last.asset_class,
      currency: last.currency,
      source: last.source,
      openQuantity,
      avgCost,
      costBasis,
      costBasisCzk,
      realizedPnl: realized,
      buys: allBuys,
    });
  }

  return positions.sort((a, b) => b.costBasisCzk - a.costBasisCzk);
}

/**
 * Money-weighted return for an equity/crypto position: buys are negative flows,
 * sells positive, and the current market value is a final positive flow.
 */
export function positionXirr(
  trades: Trade[],
  currentValue: number,
  asOf: Date = new Date(),
): number | null {
  const flows: CashFlow[] = trades.map((t) => ({
    date: new Date(t.executed_at),
    amount:
      (t.side === "buy" ? -1 : 1) * (t.quantity * t.price) -
      (t.side === "buy" ? t.fee : -t.fee),
  }));
  if (currentValue > 0) flows.push({ date: asOf, amount: currentValue });
  return xirr(flows);
}
