import type { Trade, FingoodCashflow } from "./types";

// Cumulative "what I paid" (cost basis / invested) up to a given date — the dashed
// line that sits under the value line in each section's chart.

/** Trades (crypto, T212): net invested in CZK (buys add, sells remove), via frozen FX. */
export function tradeCostAt(trades: Trade[], date: string): number {
  return trades.reduce((s, t) => {
    if (t.executed_at.slice(0, 10) > date) return s;
    const fx = t.fx_rate_czk ?? 1;
    const gross = t.quantity * t.price * fx;
    const fee = t.fee * fx;
    return s + (t.side === "buy" ? gross + fee : -(gross - fee));
  }, 0);
}

/** Fingood: net deposits (vklady − výběry) as of a date. */
export function cashflowCostAt(cashflows: FingoodCashflow[], date: string): number {
  return cashflows.reduce(
    (s, c) => (c.occurred_at <= date ? s + (c.kind === "deposit" ? 1 : -1) * Number(c.amount) : s),
    0,
  );
}
