import type { PortfolioSnapshot, T212DividendRow, FingoodLoan, RealEstate } from "./types";
import { deployedByDay, type HistoryInputs } from "./history";
import { buildCashflow } from "./cashflow";

// Monthly performance report. Uses daily snapshots for start/end value (per class),
// the cost-basis deployed-capital series to separate new deposits from market gain,
// and the cashflow engine for income earned in the month.

export interface ReportClassLine {
  key: string;
  label: string;
  start: number;
  end: number;
  change: number;
}

export interface MonthlyReport {
  month: string; // YYYY-MM
  label: string; // "Září 2026"
  hasData: boolean;
  startValue: number;
  endValue: number;
  change: number;
  changePct: number | null;
  netInvested: number; // new capital in (deposits/buys − sells) during the month
  marketGain: number; // change − netInvested (performance, excl. deposits)
  byClass: ReportClassLine[];
  income: { dividends: number; fingood: number; realEstate: number; total: number };
}

export interface ReportInputs {
  month: string; // YYYY-MM
  snapshots: PortfolioSnapshot[]; // ascending by taken_at
  history: HistoryInputs; // for deployed-capital reconstruction
  dividends: T212DividendRow[];
  loans: FingoodLoan[];
  realEstate: RealEstate[];
  now?: Date;
}

const CLASSES: { key: string; label: string; field: keyof PortfolioSnapshot }[] = [
  { key: "t212", label: "Trading 212", field: "t212_value_czk" },
  { key: "crypto", label: "Krypto", field: "crypto_value_czk" },
  { key: "fingood", label: "Fingood", field: "fingood_value_czk" },
  { key: "metals", label: "Drahé kovy", field: "metals_value_czk" },
  { key: "realEstate", label: "Nemovitosti", field: "real_estate_value_czk" },
];

const monthLabel = (month: string) => {
  const s = new Intl.DateTimeFormat("cs-CZ", { month: "long", year: "numeric" }).format(
    new Date(`${month}-01T12:00:00`),
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const lastDayOf = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
};

/** Distinct YYYY-MM present in the snapshots, newest first. */
export function availableReportMonths(snapshots: PortfolioSnapshot[]): string[] {
  const set = new Set<string>();
  for (const s of snapshots) set.add(s.taken_at.slice(0, 7));
  return [...set].sort().reverse();
}

export function buildMonthlyReport(input: ReportInputs): MonthlyReport {
  const now = input.now ?? new Date();
  const month = input.month;
  const monthStart = `${month}-01`;
  const monthEnd = lastDayOf(month);

  const upToEnd = input.snapshots.filter((s) => s.taken_at <= monthEnd);
  const endSnap = upToEnd[upToEnd.length - 1] ?? null;
  const beforeMonth = input.snapshots.filter((s) => s.taken_at < monthStart);
  const startSnap = beforeMonth[beforeMonth.length - 1] ?? null;

  const empty: MonthlyReport = {
    month,
    label: monthLabel(month),
    hasData: false,
    startValue: 0,
    endValue: 0,
    change: 0,
    changePct: null,
    netInvested: 0,
    marketGain: 0,
    byClass: [],
    income: { dividends: 0, fingood: 0, realEstate: 0, total: 0 },
  };

  // No snapshot within the month → nothing to report.
  if (!endSnap || endSnap.taken_at < monthStart) return empty;

  const num = (s: PortfolioSnapshot | null, field: keyof PortfolioSnapshot) => Number(s?.[field] ?? 0);

  const startValue = num(startSnap, "total_value_czk");
  const endValue = num(endSnap, "total_value_czk");
  const change = endValue - startValue;

  const byClass = CLASSES.map((c) => {
    const start = num(startSnap, c.field);
    const end = num(endSnap, c.field);
    return { key: c.key, label: c.label, start, end, change: end - start };
  });

  // New capital deployed during the month (buys/deposits − sells/withdrawals).
  const netInvested = deployedByDay(input.history)
    .filter((f) => f.date >= monthStart && f.date <= monthEnd)
    .reduce((s, f) => s + f.amount, 0);

  // Income earned in the month, from the cashflow engine (window sized to reach back
  // to the report month).
  const monthsBack = (now.getFullYear() - Number(month.slice(0, 4))) * 12 +
    (now.getMonth() - (Number(month.slice(5, 7)) - 1));
  const cf = buildCashflow({
    dividends: input.dividends,
    loans: input.loans,
    realEstate: input.realEstate,
    now,
    historyMonths: Math.max(1, monthsBack),
    projectionMonths: 0,
  });
  const bucket = cf.months.find((m) => m.month === month);
  const income = {
    dividends: bucket?.dividends ?? 0,
    fingood: bucket?.fingood ?? 0,
    realEstate: bucket?.realEstate ?? 0,
    total: (bucket?.dividends ?? 0) + (bucket?.fingood ?? 0) + (bucket?.realEstate ?? 0),
  };

  return {
    month,
    label: monthLabel(month),
    hasData: true,
    startValue,
    endValue,
    change,
    changePct: startValue > 0 ? (change / startValue) * 100 : null,
    netInvested,
    marketGain: change - netInvested,
    byClass,
    income,
  };
}
