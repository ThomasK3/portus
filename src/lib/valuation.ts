import type { SupabaseClient } from "@supabase/supabase-js";
import type { Trade, FingoodLoan, MetalHolding, RealEstate } from "./types";
import { buildPositions, unrealizedPct, type Position } from "./portfolio";
import { fingoodValueCzk } from "./fingood";
import { metalsValueCzk } from "./metals";
import { loadFxRates, toCzk } from "./fx";

export interface ValuedPosition extends Position {
  currentPrice: number | null;
  marketValue: number | null; // local currency
  marketValueCzk: number | null;
  unrealizedPctLocal: number | null;
  unrealizedCzk: number | null;
}

export interface PortfolioValuation {
  positions: ValuedPosition[];
  totals: {
    t212ValueCzk: number;
    cryptoValueCzk: number;
    fingoodValueCzk: number;
    metalsValueCzk: number;
    realEstateValueCzk: number;
    equityCostBasisCzk: number;
    totalInvestmentsCzk: number; // equities + crypto + fingood + metals + real estate (no cash)
  };
  fxRates: Map<string, number>;
}

interface T212Payload {
  source?: string;
  quantity?: number;
  avgPrice?: number;
  ppl?: number;
  assetClass?: string;
}

/**
 * Values the portfolio from the DB. Works with the user-scoped client (dashboard)
 * or the service-role client (cron).
 *
 * T212 holdings come from `quote_cache` payload (T212's own averagePrice/quantity,
 * authoritative across splits & FX). Crypto/manual holdings are reconstructed from
 * `trades` (FIFO). Order-history fills stay in `trades` only as the per-buy
 * breakdown attached to each T212 position.
 */
export async function valuePortfolio(supabase: SupabaseClient): Promise<PortfolioValuation> {
  const [{ data: trades }, { data: quotes }, fxRates] = await Promise.all([
    supabase.from("trades").select("*"),
    supabase.from("quote_cache").select("*"),
    loadFxRates(supabase),
  ]);

  const allTrades = (trades ?? []) as Trade[];
  const quoteMap = new Map<string, { price: number; currency: string; payload: T212Payload }>();
  for (const q of quotes ?? []) {
    quoteMap.set(q.symbol, {
      price: Number(q.price),
      currency: q.currency,
      payload: (q.payload ?? {}) as T212Payload,
    });
  }

  // T212 order-history fills grouped by symbol → expandable buys breakdown.
  const t212FillsBySymbol = new Map<string, Trade[]>();
  for (const t of allTrades) {
    if (t.source !== "t212") continue;
    const arr = t212FillsBySymbol.get(t.symbol) ?? [];
    arr.push(t);
    t212FillsBySymbol.set(t.symbol, arr);
  }

  const positions: ValuedPosition[] = [];
  let t212ValueCzk = 0;
  let cryptoValueCzk = 0;
  let equityCostBasisCzk = 0;

  // --- T212 positions from the authoritative portfolio snapshot ---
  for (const [symbol, quote] of quoteMap) {
    const p = quote.payload;
    if (p.source !== "t212" || !p.quantity || p.avgPrice == null) continue;

    const quantity = Number(p.quantity);
    const avgCost = Number(p.avgPrice);
    const currentPrice = quote.price;
    const currency = quote.currency;
    const marketValue = currentPrice * quantity;
    const marketValueCzk = toCzk(marketValue, currency, fxRates);
    const costBasisLocal = avgCost * quantity;
    const costBasisCzk = toCzk(costBasisLocal, currency, fxRates);

    t212ValueCzk += marketValueCzk;
    equityCostBasisCzk += costBasisCzk;

    const buys = (t212FillsBySymbol.get(symbol) ?? [])
      .filter((t) => t.side === "buy")
      .map((t) => ({
        quantity: t.quantity,
        price: t.price,
        fee: t.fee,
        executedAt: t.executed_at,
        fxRateCzk: t.fx_rate_czk,
      }));

    positions.push({
      symbol,
      assetClass: p.assetClass ?? "equity",
      currency,
      source: "t212",
      openQuantity: quantity,
      avgCost,
      costBasis: costBasisLocal,
      costBasisCzk,
      realizedPnl: 0,
      buys,
      currentPrice,
      marketValue,
      marketValueCzk,
      unrealizedPctLocal: unrealizedPct(currentPrice, avgCost),
      unrealizedCzk: marketValueCzk - costBasisCzk,
    });
  }

  // --- Crypto / manual positions reconstructed from trades (FIFO) ---
  const nonT212 = allTrades.filter((t) => t.source !== "t212");
  for (const pos of buildPositions(nonT212)) {
    if (pos.openQuantity <= 1e-9) continue;
    const quote = quoteMap.get(pos.symbol);
    const currentPrice = quote?.price ?? null;
    const currency = quote?.currency ?? pos.currency;
    const marketValue = currentPrice !== null ? currentPrice * pos.openQuantity : null;
    const marketValueCzk = marketValue !== null ? toCzk(marketValue, currency, fxRates) : null;

    if (marketValueCzk !== null) {
      if (pos.assetClass === "crypto") cryptoValueCzk += marketValueCzk;
      else t212ValueCzk += marketValueCzk;
    }

    positions.push({
      ...pos,
      currentPrice,
      marketValue,
      marketValueCzk,
      unrealizedPctLocal: currentPrice !== null ? unrealizedPct(currentPrice, pos.avgCost) : null,
      unrealizedCzk: marketValueCzk !== null ? marketValueCzk - pos.costBasisCzk : null,
    });
  }

  positions.sort((a, b) => (b.marketValueCzk ?? 0) - (a.marketValueCzk ?? 0));

  const [{ data: loans }, { data: metals }, { data: realEstate }] = await Promise.all([
    supabase.from("fingood_loans").select("*"),
    supabase.from("metal_holdings").select("*"),
    supabase.from("real_estate").select("*"),
  ]);
  const fingoodCzk = fingoodValueCzk((loans ?? []) as FingoodLoan[]);
  const metalsCzk = metalsValueCzk((metals ?? []) as MetalHolding[], fxRates);
  const realEstateCzk = ((realEstate ?? []) as RealEstate[]).reduce(
    (s, r) => s + Number(r.value_czk),
    0,
  );

  return {
    positions,
    totals: {
      t212ValueCzk,
      cryptoValueCzk,
      fingoodValueCzk: fingoodCzk,
      metalsValueCzk: metalsCzk,
      realEstateValueCzk: realEstateCzk,
      equityCostBasisCzk,
      totalInvestmentsCzk:
        t212ValueCzk + cryptoValueCzk + fingoodCzk + metalsCzk + realEstateCzk,
    },
    fxRates,
  };
}
