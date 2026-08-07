import type { ValuedPosition } from "./valuation";
import type { PositionRow } from "@/components/PositionsTable";

// Flatten valued positions into the serializable shape the client table expects.
export function toRows(positions: ValuedPosition[]): PositionRow[] {
  return positions.map((p) => ({
    symbol: p.symbol,
    assetClass: p.assetClass,
    currency: p.currency,
    openQuantity: p.openQuantity,
    avgCost: p.avgCost,
    currentPrice: p.currentPrice,
    marketValueCzk: p.marketValueCzk,
    unrealizedPctLocal: p.unrealizedPctLocal,
    unrealizedCzk: p.unrealizedCzk,
    buys: p.buys.map((b) => ({
      quantity: b.quantity,
      price: b.price,
      executedAt: b.executedAt,
    })),
  }));
}
