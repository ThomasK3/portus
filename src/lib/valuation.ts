import type { SupabaseClient } from "@supabase/supabase-js";
import type { Trade, FingoodLoan, FingoodCashflow, MetalHolding, RealEstate } from "./types";
import { buildPositions, unrealizedPct, type Position } from "./portfolio";
import { fingoodValueCzk } from "./fingood";
import { metalsMarketCzk, SPOT_SYMBOL } from "./metals";
import type { MetalType } from "./types";
import { loadFxRates, toCzk } from "./fx";
import type { Movement } from "./episodes";

export interface ValuedPosition extends Position {
  currentPrice: number | null;
  marketValue: number | null; // local currency
  marketValueCzk: number | null;
  unrealizedPctLocal: number | null;
  unrealizedCzk: number | null;
  movements: Movement[]; // all buys+sells for this symbol, for holding episodes
}

function toMovements(trades: Trade[]): Movement[] {
  return trades.map((t) => ({
    side: t.side as "buy" | "sell",
    quantity: t.quantity,
    price: t.price,
    executedAt: t.executed_at,
  }));
}

export interface PortfolioValuation {
  positions: ValuedPosition[];
  totals: {
    t212ValueCzk: number;
    t212Ppl: number; // unrealised P/L (authoritative from T212 account)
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
export async function valuePortfolio(
  supabase: SupabaseClient,
  userId?: string,
): Promise<PortfolioValuation> {
  // With the user-scoped client (dashboard) RLS filters rows; with the service-role
  // client (cron), pass userId to scope every read to that user.
  const scoped = (table: string) => {
    const q = supabase.from(table).select("*");
    return userId ? q.eq("user_id", userId) : q;
  };

  const [{ data: trades }, { data: quotes }, fxRates] = await Promise.all([
    scoped("trades"),
    scoped("quote_cache"),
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
  let positionsT212Czk = 0;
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

    positionsT212Czk += marketValueCzk;
    equityCostBasisCzk += costBasisCzk;

    const symbolFills = t212FillsBySymbol.get(symbol) ?? [];
    const buys = symbolFills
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
      movements: toMovements(symbolFills),
      currentPrice,
      marketValue,
      marketValueCzk,
      unrealizedPctLocal: unrealizedPct(currentPrice, avgCost),
      unrealizedCzk: marketValueCzk - costBasisCzk,
    });
  }

  // --- Crypto / manual positions reconstructed from trades (FIFO) ---
  const nonT212 = allTrades.filter((t) => t.source !== "t212");
  const nonT212BySymbol = new Map<string, Trade[]>();
  for (const t of nonT212) {
    const arr = nonT212BySymbol.get(t.symbol) ?? [];
    arr.push(t);
    nonT212BySymbol.set(t.symbol, arr);
  }
  for (const pos of buildPositions(nonT212)) {
    if (pos.openQuantity <= 1e-9) continue;
    const quote = quoteMap.get(pos.symbol);
    const currentPrice = quote?.price ?? null;
    const currency = quote?.currency ?? pos.currency;
    const marketValue = currentPrice !== null ? currentPrice * pos.openQuantity : null;
    const marketValueCzk = marketValue !== null ? toCzk(marketValue, currency, fxRates) : null;

    if (marketValueCzk !== null) {
      if (pos.assetClass === "crypto") cryptoValueCzk += marketValueCzk;
      else positionsT212Czk += marketValueCzk;
    }

    positions.push({
      ...pos,
      movements: toMovements(nonT212BySymbol.get(pos.symbol) ?? []),
      currentPrice,
      marketValue,
      marketValueCzk,
      unrealizedPctLocal: currentPrice !== null ? unrealizedPct(currentPrice, pos.avgCost) : null,
      unrealizedCzk: marketValueCzk !== null ? marketValueCzk - pos.costBasisCzk : null,
    });
  }

  positions.sort((a, b) => (b.marketValueCzk ?? 0) - (a.marketValueCzk ?? 0));

  const [
    { data: loans },
    { data: cashflows },
    { data: metals },
    { data: realEstate },
    { data: account },
  ] = await Promise.all([
    scoped("fingood_loans"),
    scoped("fingood_cashflows"),
    scoped("metal_holdings"),
    scoped("real_estate"),
    (userId
      ? supabase.from("t212_account").select("*").eq("user_id", userId)
      : supabase.from("t212_account").select("*")
    ).maybeSingle(),
  ]);

  // Authoritative T212 account value/P&L when synced; else fall back to positions.
  const t212ValueCzk = account?.total != null ? Number(account.total) : positionsT212Czk;
  const t212Ppl =
    account?.ppl != null ? Number(account.ppl) : positionsT212Czk - equityCostBasisCzk;
  const fingoodCzk = fingoodValueCzk(
    (loans ?? []) as FingoodLoan[],
    (cashflows ?? []) as FingoodCashflow[],
  );

  // Spot CZK/gram per metal, from quote_cache (populated by /api/cron/metals).
  const spotPerGram = new Map<MetalType, number>();
  for (const metal of ["gold", "silver", "platinum", "palladium"] as MetalType[]) {
    const q = quoteMap.get(SPOT_SYMBOL[metal]);
    if (q) spotPerGram.set(metal, q.price);
  }
  const metalsCzk = metalsMarketCzk((metals ?? []) as MetalHolding[], fxRates, spotPerGram);
  const realEstateCzk = ((realEstate ?? []) as RealEstate[]).reduce(
    (s, r) => s + Number(r.value_czk),
    0,
  );

  return {
    positions,
    totals: {
      t212ValueCzk,
      t212Ppl,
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
