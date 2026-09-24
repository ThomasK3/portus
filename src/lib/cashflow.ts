import type { FingoodLoan, RealEstate, T212DividendRow } from "./types";
import { loanMetrics } from "./fingood";

// Monthly income cashflow, aggregated across the income sources we can date
// reliably:
//   - dividends: real T212 payments, bucketed by paid date;
//   - fingood:   monthly interest accrued from each loan's schedule (bullet loan,
//                interest each month from invest date to maturity);
//   - realEstate: net rent (income − estimated expenses), recurring each month.
// Past months are realized; future months (fingood schedule still to run + rent
// going forward) are a projection. Dividends aren't projected — they're irregular.

// Income sources, in stack order. Kept here (not in the client chart) so server
// components can import it across the RSC boundary without it becoming a proxy.
export const CASHFLOW_SERIES = [
  { key: "dividends", label: "Dividendy", color: "#6366F1" },
  { key: "fingood", label: "Fingood úrok", color: "#10B981" },
  { key: "realEstate", label: "Nemovitost", color: "#EC4899" },
] as const;

export interface MonthCashflow {
  month: string; // "YYYY-MM"
  dividends: number;
  fingood: number;
  realEstate: number;
  total: number;
  future: boolean;
}

export interface CashflowSummary {
  thisMonth: number;
  last12Total: number;
  avgMonthly: number; // trailing 12-month average of realized income
}

export interface CashflowResult {
  months: MonthCashflow[]; // history + projection, contiguous, chronological
  summary: CashflowSummary;
}

export interface CashflowInputs {
  dividends: T212DividendRow[];
  loans: FingoodLoan[];
  realEstate: RealEstate[];
  now?: Date;
  historyMonths?: number; // past months to show (default 12)
  projectionMonths?: number; // future months to show (default 6)
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

function addMonths(d: Date, n: number): Date {
  const r = new Date(d);
  r.setMonth(r.getMonth() + n);
  return r;
}

export function buildCashflow(input: CashflowInputs): CashflowResult {
  const now = input.now ?? new Date();
  const historyMonths = input.historyMonths ?? 12;
  const projectionMonths = input.projectionMonths ?? 6;
  const thisMonthKey = monthKey(now);

  // Empty bucket per source, keyed by month.
  const bucket = new Map<string, { dividends: number; fingood: number; realEstate: number }>();
  const get = (key: string) => {
    let b = bucket.get(key);
    if (!b) {
      b = { dividends: 0, fingood: 0, realEstate: 0 };
      bucket.set(key, b);
    }
    return b;
  };

  // Dividends — realized only, by paid date.
  for (const d of input.dividends) {
    get(monthKey(new Date(d.paid_on))).dividends += Number(d.amount) || 0;
  }

  // Fingood — spread each loan's monthly interest across its schedule. The k-th
  // month of interest lands on the k-th monthly anniversary of the invest date, so
  // months up to now are realized and the rest are projected to maturity.
  for (const loan of input.loans) {
    const m = loanMetrics(loan, now);
    if (m.monthlyInterest <= 0 || m.termMonths <= 0) continue;
    const invested = new Date(loan.invested_at);
    for (let k = 1; k <= m.termMonths; k++) {
      get(monthKey(addMonths(invested, k))).fingood += m.monthlyInterest;
    }
  }

  // Real estate — net rent recurs every month from the start date onward. Past
  // months realized, future months projected over the projection window.
  for (const re of input.realEstate) {
    const net = (Number(re.monthly_income_czk) || 0) - (Number(re.monthly_expenses_czk) || 0);
    if (net === 0) continue;
    const start = new Date(re.invested_at ?? re.created_at);
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const end = addMonths(new Date(now.getFullYear(), now.getMonth(), 1), projectionMonths);
    while (cursor <= end) {
      get(monthKey(cursor)).realEstate += net;
      cursor = addMonths(cursor, 1);
    }
  }

  // Contiguous window: historyMonths back … projectionMonths forward.
  const start = addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -historyMonths);
  const months: MonthCashflow[] = [];
  for (let i = 0; i <= historyMonths + projectionMonths; i++) {
    const d = addMonths(start, i);
    const key = monthKey(d);
    const b = bucket.get(key) ?? { dividends: 0, fingood: 0, realEstate: 0 };
    months.push({
      month: key,
      dividends: b.dividends,
      fingood: b.fingood,
      realEstate: b.realEstate,
      total: b.dividends + b.fingood + b.realEstate,
      future: key > thisMonthKey,
    });
  }

  // Summary from realized months (this month and the 11 before it).
  const realized = months.filter((m) => !m.future);
  const last12 = realized.slice(-12);
  const last12Total = last12.reduce((s, m) => s + m.total, 0);
  const thisMonth = months.find((m) => m.month === thisMonthKey)?.total ?? 0;

  return {
    months,
    summary: {
      thisMonth,
      last12Total,
      avgMonthly: last12.length ? last12Total / last12.length : 0,
    },
  };
}
