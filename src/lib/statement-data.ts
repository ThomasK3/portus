import type { SupabaseClient } from "@supabase/supabase-js";
import { valuePortfolio } from "./valuation";
import { SPOT_SYMBOL } from "./metals";
import type { StatementData } from "./statement";
import type {
  Trade,
  MetalHolding,
  MetalType,
  FingoodLoan,
  FingoodCashflow,
  RealEstate,
  T212DividendRow,
  T212Account,
  PortfolioSnapshot,
} from "./types";

// Everything a statement needs, loaded once with the user-scoped client (RLS).
export async function loadStatementData(supabase: SupabaseClient): Promise<StatementData> {
  const [
    valuation,
    { data: snapshots },
    { data: trades },
    { data: metals },
    { data: loans },
    { data: cashflows },
    { data: realEstate },
    { data: dividends },
    { data: account },
    { data: spots },
  ] = await Promise.all([
    valuePortfolio(supabase),
    supabase.from("portfolio_snapshots").select("*").order("taken_at", { ascending: true }),
    supabase.from("trades").select("*"),
    supabase.from("metal_holdings").select("*"),
    supabase.from("fingood_loans").select("*"),
    supabase.from("fingood_cashflows").select("*"),
    supabase.from("real_estate").select("*"),
    supabase.from("t212_dividends").select("*"),
    supabase.from("t212_account").select("*").maybeSingle(),
    supabase.from("quote_cache").select("symbol, price").in("symbol", Object.values(SPOT_SYMBOL)),
  ]);

  const spotPerGram = new Map<MetalType, number>();
  for (const [metal, symbol] of Object.entries(SPOT_SYMBOL) as [MetalType, string][]) {
    const q = (spots ?? []).find((x) => x.symbol === symbol);
    if (q) spotPerGram.set(metal, Number(q.price));
  }

  return {
    trades: (trades ?? []) as Trade[],
    metals: (metals ?? []) as MetalHolding[],
    loans: (loans ?? []) as FingoodLoan[],
    cashflows: (cashflows ?? []) as FingoodCashflow[],
    realEstate: (realEstate ?? []) as RealEstate[],
    dividends: (dividends ?? []) as T212DividendRow[],
    snapshots: (snapshots ?? []) as PortfolioSnapshot[],
    account: account as T212Account | null,
    positions: valuation.positions,
    totals: valuation.totals,
    fxRates: valuation.fxRates,
    spotPerGram,
  };
}
