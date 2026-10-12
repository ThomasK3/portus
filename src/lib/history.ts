import type {
  Trade,
  MetalHolding,
  FingoodLoan,
  FingoodCashflow,
  RealEstate,
  PortfolioSnapshot,
} from "./types";
import { loanMetrics } from "./fingood";
import { metalCostCzk } from "./metals";

// Per-asset VALUE over time (CZK), each line independent (NOT stacked) and starting
// at that asset's first acquisition — undefined before, so the line begins there.
//
// Without historical market prices we anchor each asset at its acquisition cost and
// draw to today's real market value ("bod nákupu → čára do aktuální hodnoty"):
//   - t212 / crypto: cumulative cost from trades (buys add, sells remove), in CZK
//     via the frozen per-trade FX. Money terms → immune to stock splits.
//   - metals: cumulative purchase cost converted to CZK.
//   - fingood: EXACT — deposits − withdrawals + interest accrued by that date.
// From the first daily snapshot onward, real snapshot values take over; today's
// point is the live current market value per asset.

export interface HistoryPoint {
  date: string;
  t212?: number;
  crypto?: number;
  metals?: number;
  fingood?: number;
  realEstate?: number;
}

export interface HistoryInputs {
  trades: Trade[];
  metals: MetalHolding[];
  loans: FingoodLoan[];
  cashflows: FingoodCashflow[];
  realEstate: RealEstate[];
  snapshots: PortfolioSnapshot[];
  fxRates: Map<string, number>;
  current: { t212: number; crypto: number; metals: number; fingood: number; realEstate: number };
}

const day = (iso: string) => iso.slice(0, 10);
const min = (a: string | null, b: string) => (a === null || b < a ? b : a);

// Cost basis of holdings over time (CZK), per-day deltas. Average-cost method in
// money terms: a buy adds its cost, a sell removes the average cost of the shares
// sold (clamped so it can't go below zero — safe across stock splits, which change
// share counts but not money). Non-negative, unlike net invested (buys − sells).
export function costBasisDeltas(trades: Trade[]): { deltaByDay: Map<string, number>; start: string | null } {
  const sorted = [...trades].sort((a, b) => (a.executed_at < b.executed_at ? -1 : 1));
  const lots = new Map<string, { qty: number; cost: number }>();
  const deltaByDay = new Map<string, number>();
  let start: string | null = null;

  for (const t of sorted) {
    const fx = t.fx_rate_czk ?? 1;
    const d = day(t.executed_at);
    start = min(start, d);
    const lot = lots.get(t.symbol) ?? { qty: 0, cost: 0 };
    let delta = 0;
    if (t.side === "buy") {
      const c = (t.quantity * t.price + t.fee) * fx;
      lot.qty += t.quantity;
      lot.cost += c;
      delta = c;
    } else if (lot.qty > 1e-9) {
      const avg = lot.cost / lot.qty;
      const qSold = Math.min(t.quantity, lot.qty);
      const removed = qSold * avg;
      lot.qty -= qSold;
      lot.cost -= removed;
      delta = -removed;
    }
    lots.set(t.symbol, lot);
    deltaByDay.set(d, (deltaByDay.get(d) ?? 0) + delta);
  }
  return { deltaByDay, start };
}

// Per-day capital deployed across all classes (CZK), from the same cost-basis logic
// as the value chart: > 0 = capital put in that day (buy/deposit/purchase), < 0 =
// capital returned (sell/withdrawal). Used for XIRR flows and for "new capital in a
// month" in the monthly report.
export function deployedByDay(input: HistoryInputs): { date: string; amount: number }[] {
  const cryptoTrades = input.trades.filter((t) => t.asset_class === "crypto");
  const t212Trades = input.trades.filter((t) => t.asset_class !== "crypto");
  const { deltaByDay: t212Flow } = costBasisDeltas(t212Trades);
  const { deltaByDay: cryptoFlow } = costBasisDeltas(cryptoTrades);

  const byDay = new Map<string, number>();
  const add = (d: string, deployed: number) => byDay.set(d, (byDay.get(d) ?? 0) + deployed);

  for (const [d, v] of t212Flow) add(d, v);
  for (const [d, v] of cryptoFlow) add(d, v);
  for (const h of input.metals) add(day(h.purchased_at), metalCostCzk(h, input.fxRates));
  for (const c of input.cashflows) {
    add(day(c.occurred_at), (c.kind === "deposit" ? 1 : -1) * Number(c.amount));
  }
  for (const r of input.realEstate) add(day(r.invested_at ?? r.created_at), Number(r.value_czk));

  return [...byDay.entries()]
    .filter(([, deployed]) => Math.abs(deployed) > 1e-6)
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

// Dated capital flows for a money-weighted return (XIRR): each buy/deposit is
// capital deployed (money out of pocket, negative), each sell/withdrawal is money
// back (positive), and today's total current value is the terminal positive flow.
// Return = the annualized rate on invested capital. Note: T212 current value
// includes free cash (account.total), a minor approximation for XIRR purposes.
export function buildInvestedCashflows(input: HistoryInputs): { date: string; amount: number }[] {
  const today = new Date().toISOString().slice(0, 10);

  // Invested = deployed capital as negative flows (money out of pocket).
  const flows = deployedByDay(input).map((f) => ({ date: f.date, amount: -f.amount }));

  const terminal =
    input.current.t212 +
    input.current.crypto +
    input.current.metals +
    input.current.fingood +
    input.current.realEstate;
  flows.push({ date: today, amount: terminal });

  return flows.sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function buildValueHistory(input: HistoryInputs): HistoryPoint[] {
  const today = new Date().toISOString().slice(0, 10);

  // Cost basis over time per asset class + each asset's first acquisition date
  // (so each line starts at acquisition, on its own — not stacked).
  const cryptoTrades = input.trades.filter((t) => t.asset_class === "crypto");
  const t212Trades = input.trades.filter((t) => t.asset_class !== "crypto");
  const { deltaByDay: t212Flow, start: t212Start } = costBasisDeltas(t212Trades);
  const { deltaByDay: cryptoFlow, start: cryptoStart } = costBasisDeltas(cryptoTrades);

  const metalsFlow = new Map<string, number>();
  const fgCashFlow = new Map<string, number>();
  const reFlow = new Map<string, number>();
  let metalsStart: string | null = null;
  let fingoodStart: string | null = null;
  let reStart: string | null = null;
  for (const h of input.metals) {
    const d = day(h.purchased_at);
    metalsFlow.set(d, (metalsFlow.get(d) ?? 0) + metalCostCzk(h, input.fxRates));
    metalsStart = min(metalsStart, d);
  }
  for (const c of input.cashflows) {
    const d = day(c.occurred_at);
    fgCashFlow.set(d, (fgCashFlow.get(d) ?? 0) + (c.kind === "deposit" ? 1 : -1) * Number(c.amount));
    fingoodStart = min(fingoodStart, d);
  }
  for (const l of input.loans) fingoodStart = min(fingoodStart, day(l.invested_at));
  for (const r of input.realEstate) {
    const d = day(r.invested_at ?? r.created_at);
    reFlow.set(d, (reFlow.get(d) ?? 0) + Number(r.value_czk));
    reStart = min(reStart, d);
  }

  const snapByDay = new Map<string, PortfolioSnapshot>();
  for (const s of input.snapshots) snapByDay.set(day(s.taken_at), s);

  // When we have real historical snapshots (backfill or accumulated daily), use
  // them directly — real market value over time. Each asset stays undefined before
  // its acquisition so its line still starts there. Today = live current value.
  if (snapByDay.size >= 2) {
    const dates = new Set<string>(snapByDay.keys());
    dates.add(today);
    const val = (start: string | null, d: string, snapVal: number | undefined, cur: number) => {
      if (start === null || d < start) return undefined;
      return d === today ? cur : (snapVal ?? 0);
    };
    return [...dates].sort().map((d) => {
      const s = snapByDay.get(d);
      return {
        date: d,
        t212: val(t212Start, d, s?.t212_value_czk, input.current.t212),
        crypto: val(cryptoStart, d, s?.crypto_value_czk, input.current.crypto),
        metals: val(metalsStart, d, s?.metals_value_czk ?? undefined, input.current.metals),
        fingood: val(fingoodStart, d, s?.fingood_value_czk, input.current.fingood),
        realEstate: val(reStart, d, s?.real_estate_value_czk ?? undefined, input.current.realEstate),
      };
    });
  }

  const dates = new Set<string>([today]);
  for (const m of [t212Flow, cryptoFlow, metalsFlow, fgCashFlow, reFlow]) {
    for (const k of m.keys()) dates.add(k);
  }
  for (const l of input.loans) dates.add(day(l.invested_at));
  for (const k of snapByDay.keys()) dates.add(k);
  const sorted = [...dates].sort();

  let t212 = 0;
  let crypto = 0;
  let metals = 0;
  let fgCash = 0;
  let re = 0;
  const series: HistoryPoint[] = [];

  for (const d of sorted) {
    t212 += t212Flow.get(d) ?? 0;
    crypto += cryptoFlow.get(d) ?? 0;
    metals += metalsFlow.get(d) ?? 0;
    fgCash += fgCashFlow.get(d) ?? 0;
    re += reFlow.get(d) ?? 0;

    const asOf = new Date(`${d}T23:59:59Z`);
    let fgInterest = 0;
    for (const l of input.loans) {
      if (new Date(l.invested_at) <= asOf) fgInterest += loanMetrics(l, asOf).receivedInterest;
    }

    // Undefined before an asset exists → its line starts at acquisition, on its own.
    const point: HistoryPoint = { date: d };
    if (t212Start !== null && d >= t212Start) point.t212 = Math.max(0, t212);
    if (cryptoStart !== null && d >= cryptoStart) point.crypto = Math.max(0, crypto);
    if (metalsStart !== null && d >= metalsStart) point.metals = Math.max(0, metals);
    if (fingoodStart !== null && d >= fingoodStart) point.fingood = Math.max(0, fgCash + fgInterest);
    if (reStart !== null && d >= reStart) point.realEstate = Math.max(0, re);

    const snap = snapByDay.get(d);
    if (snap) {
      if (t212Start !== null) point.t212 = snap.t212_value_czk;
      if (cryptoStart !== null) point.crypto = snap.crypto_value_czk;
      if (metalsStart !== null) point.metals = snap.metals_value_czk ?? 0;
      if (fingoodStart !== null) point.fingood = snap.fingood_value_czk;
      if (reStart !== null) point.realEstate = snap.real_estate_value_czk ?? 0;
    }
    if (d === today) {
      if (t212Start !== null) point.t212 = input.current.t212;
      if (cryptoStart !== null) point.crypto = input.current.crypto;
      if (metalsStart !== null) point.metals = input.current.metals;
      if (fingoodStart !== null) point.fingood = input.current.fingood;
      if (reStart !== null) point.realEstate = input.current.realEstate;
    }
    series.push(point);
  }

  return series;
}
