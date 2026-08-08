import type { ValuedPosition } from "./valuation";
import type { PositionRow } from "@/components/PositionsTable";
import { buildEpisodes } from "./episodes";

// Flatten valued positions into the serializable shape the client table expects,
// with movement history split into holding episodes (current open + closed periods).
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
    logo: `https://images.financialmodelingprep.com/symbol/${p.symbol.toUpperCase()}.png`,
    episodes: buildEpisodes(p.movements),
  }));
}
