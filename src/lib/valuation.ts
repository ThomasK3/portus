import type { SupabaseClient } from "@supabase/supabase-js";
import type { Trade, FingoodLoan, FingoodPayment } from "./types";
import { buildPositions, unrealizedPct, type Position } from "./portfolio";
import { fingoodValueCzk } from "./fingood";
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
    equityCostBasisCzk: number;
    totalInvestmentsCzk: number; // equities + crypto + fingood (no cash)
  };
  fxRates: Map<string, number>;
}

/**
 * Values every open position using cached quotes and stored FX. Works with either
 * the user-scoped client (dashboard) or the service-role client (cron).
 */
export async function valuePortfolio(supabase: SupabaseClient): Promise<PortfolioValuation> {
  const [{ data: trades }, { data: quotes }, fxRates] = await Promise.all([
    supabase.from("trades").select("*"),
    supabase.from("quote_cache").select("*"),
    loadFxRates(supabase),
  ]);

  const quoteMap = new Map<string, { price: number; currency: string }>();
  for (const q of quotes ?? []) {
    quoteMap.set(q.symbol, { price: Number(q.price), currency: q.currency });
  }

  const positions = buildPositions((trades ?? []) as Trade[]);

  let t212ValueCzk = 0;
  let cryptoValueCzk = 0;
  let equityCostBasisCzk = 0;

  const valued: ValuedPosition[] = positions
    .filter((p) => p.openQuantity > 1e-9)
    .map((p) => {
      const quote = quoteMap.get(p.symbol);
      const currentPrice = quote?.price ?? null;
      const marketValue = currentPrice !== null ? currentPrice * p.openQuantity : null;
      const valuationCurrency = quote?.currency ?? p.currency;
      const marketValueCzk =
        marketValue !== null ? toCzk(marketValue, valuationCurrency, fxRates) : null;
      const uPct = currentPrice !== null ? unrealizedPct(currentPrice, p.avgCost) : null;
      const unrealizedCzk =
        marketValueCzk !== null ? marketValueCzk - p.costBasisCzk : null;

      if (marketValueCzk !== null) {
        if (p.assetClass === "crypto") cryptoValueCzk += marketValueCzk;
        else t212ValueCzk += marketValueCzk;
      }
      if (p.assetClass !== "crypto") equityCostBasisCzk += p.costBasisCzk;

      return {
        ...p,
        currentPrice,
        marketValue,
        marketValueCzk,
        unrealizedPctLocal: uPct,
        unrealizedCzk,
      };
    });

  const [{ data: loans }, { data: payments }] = await Promise.all([
    supabase.from("fingood_loans").select("*"),
    supabase.from("fingood_payments").select("*"),
  ]);
  const fingoodCzk = fingoodValueCzk(
    (loans ?? []) as FingoodLoan[],
    (payments ?? []) as FingoodPayment[],
  );

  return {
    positions: valued,
    totals: {
      t212ValueCzk,
      cryptoValueCzk,
      fingoodValueCzk: fingoodCzk,
      equityCostBasisCzk,
      totalInvestmentsCzk: t212ValueCzk + cryptoValueCzk + fingoodCzk,
    },
    fxRates,
  };
}
