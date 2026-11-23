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
import type { ValuedPosition, PortfolioValuation } from "./valuation";
import { buildPositions } from "./portfolio";
import { costBasisDeltas } from "./history";
import { buildCashflow } from "./cashflow";
import { loanMetrics, fingoodSummary } from "./fingood";
import { metalCostCzk, metalMarketCzk, METAL_LABEL } from "./metals";

// Per-class statement ("výpis") for export. One builder feeds both the CSV download
// and the printable PDF page, so the two always contain the same numbers.
//
// Period is either "now" (current snapshot: live positions/holdings) or a month
// "YYYY-MM": start/end value from daily snapshots, the class's activity within the
// month (trades, dividends, deposits, purchases) and holdings as of month end,
// reconstructed from the transaction history.

export const STATEMENT_CLASSES = {
  t212: { label: "Trading 212", field: "t212_value_czk", slug: "t212" },
  crypto: { label: "Krypto", field: "crypto_value_czk", slug: "krypto" },
  metals: { label: "Drahé kovy", field: "metals_value_czk", slug: "kovy" },
  fingood: { label: "Fingood", field: "fingood_value_czk", slug: "fingood" },
  realEstate: { label: "Nemovitosti", field: "real_estate_value_czk", slug: "nemovitosti" },
  all: { label: "Celé portfolio", field: "total_value_czk", slug: "portfolio" },
} as const satisfies Record<string, { label: string; field: keyof PortfolioSnapshot; slug: string }>;

export type StatementClass = keyof typeof STATEMENT_CLASSES;
/** A single asset class; "all" is composed from these. */
type AssetClass = Exclude<StatementClass, "all">;
const ASSET_CLASSES: AssetClass[] = ["t212", "crypto", "metals", "fingood", "realEstate"];

export function isStatementClass(s: string): s is StatementClass {
  return Object.hasOwn(STATEMENT_CLASSES, s);
}

/** "now" | "YYYY-MM" from a query param; null when malformed. */
export function parsePeriod(m: string | null | undefined): string | null {
  if (!m || m === "now") return "now";
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null;
}

export type CellKind = "text" | "date" | "money" | "number" | "pct";
export type Cell = string | number | null;

export interface StatementColumn {
  label: string;
  kind: CellKind;
  digits?: number; // for "number"
}

export interface StatementSection {
  title: string;
  columns: StatementColumn[];
  rows: Cell[][];
  note?: string;
}

export interface StatementStat {
  label: string;
  value: Cell;
  kind: CellKind;
}

export interface Statement {
  cls: StatementClass;
  classLabel: string;
  period: string; // "now" | "YYYY-MM"
  periodLabel: string;
  asOf: string; // YYYY-MM-DD
  stats: StatementStat[];
  sections: StatementSection[];
  notes: string[];
}

export interface StatementData {
  trades: Trade[];
  metals: MetalHolding[];
  loans: FingoodLoan[];
  cashflows: FingoodCashflow[];
  realEstate: RealEstate[];
  dividends: T212DividendRow[];
  snapshots: PortfolioSnapshot[]; // ascending by taken_at
  account: T212Account | null;
  positions: ValuedPosition[];
  totals: PortfolioValuation["totals"];
  fxRates: Map<string, number>;
  spotPerGram: Map<MetalType, number>;
  now?: Date;
}

const day = (iso: string) => iso.slice(0, 10);
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function monthLabel(month: string): string {
  const s = new Intl.DateTimeFormat("cs-CZ", { month: "long", year: "numeric" }).format(
    new Date(`${month}-01T12:00:00`),
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function lastDayOf(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
}

const isCryptoTrade = (t: Trade) => t.asset_class === "crypto";
const classTrades = (cls: "t212" | "crypto", trades: Trade[]) =>
  trades.filter((t) => (cls === "crypto" ? isCryptoTrade(t) : !isCryptoTrade(t)));

/** Dates that carry information for a class: non-zero snapshots + its own activity. */
function classDates(cls: StatementClass, data: StatementData): string[] {
  if (cls === "all") return ASSET_CLASSES.flatMap((c) => classDates(c, data));
  const field = STATEMENT_CLASSES[cls].field;
  const dates = data.snapshots.filter((s) => Number(s[field] ?? 0) > 0).map((s) => s.taken_at);
  switch (cls) {
    case "t212":
      dates.push(...classTrades("t212", data.trades).map((t) => t.executed_at));
      dates.push(...data.dividends.map((d) => d.paid_on));
      break;
    case "crypto":
      dates.push(...classTrades("crypto", data.trades).map((t) => t.executed_at));
      break;
    case "metals":
      dates.push(...data.metals.map((h) => h.purchased_at));
      break;
    case "fingood":
      dates.push(...data.cashflows.map((c) => c.occurred_at));
      dates.push(...data.loans.map((l) => l.invested_at));
      break;
    case "realEstate":
      dates.push(...data.realEstate.map((r) => r.invested_at ?? r.created_at));
      break;
  }
  return dates;
}

/**
 * Export period options from a class's relevant dates: "Aktuální stav" first, then
 * every month that has data (newest first, never in the future). Class pages pass
 * the dates they already load (snapshots with value + own activity).
 */
export function exportPeriods(dates: string[], now: Date = new Date()): { value: string; label: string }[] {
  const thisMonth = isoDay(now).slice(0, 7);
  const months = new Set<string>();
  for (const d of dates) {
    const m = d.slice(0, 7);
    if (m <= thisMonth) months.add(m);
  }
  return [
    { value: "now", label: "Aktuální stav" },
    ...[...months].sort().reverse().map((m) => ({ value: m, label: monthLabel(m) })),
  ];
}

export function statementPeriods(cls: StatementClass, data: StatementData) {
  return exportPeriods(classDates(cls, data), data.now);
}

// --- Section builders -------------------------------------------------------

const TRADE_COLUMNS: StatementColumn[] = [
  { label: "Datum", kind: "date" },
  { label: "Symbol", kind: "text" },
  { label: "Strana", kind: "text" },
  { label: "Množství", kind: "number", digits: 6 },
  { label: "Cena", kind: "number", digits: 2 },
  { label: "Měna", kind: "text" },
  { label: "Poplatek", kind: "number", digits: 2 },
  { label: "Kurz CZK", kind: "number", digits: 4 },
  { label: "Celkem (CZK)", kind: "money" },
  { label: "Zdroj", kind: "text" },
];

function tradesSection(title: string, trades: Trade[]): StatementSection {
  const rows = [...trades]
    .sort((a, b) => (a.executed_at < b.executed_at ? -1 : 1))
    .map((t) => {
      const fx = t.fx_rate_czk ?? 1;
      const gross = t.quantity * t.price;
      const total = (t.side === "buy" ? gross + t.fee : gross - t.fee) * fx;
      return [
        day(t.executed_at),
        t.symbol,
        t.side === "buy" ? "Nákup" : "Prodej",
        t.quantity,
        t.price,
        t.currency,
        t.fee,
        t.fx_rate_czk,
        total,
        t.source,
      ];
    });
  return { title, columns: TRADE_COLUMNS, rows };
}

function dividendsSection(title: string, dividends: T212DividendRow[]): StatementSection {
  const rows = [...dividends]
    .sort((a, b) => (a.paid_on < b.paid_on ? -1 : 1))
    .map((d) => [day(d.paid_on), d.ticker, d.quantity, d.gross_per_share, Number(d.amount), d.currency]);
  return {
    title,
    columns: [
      { label: "Datum", kind: "date" },
      { label: "Ticker", kind: "text" },
      { label: "Počet akcií", kind: "number", digits: 6 },
      { label: "Hrubá / akcie", kind: "number", digits: 4 },
      { label: "Částka", kind: "number", digits: 2 },
      { label: "Měna", kind: "text" },
    ],
    rows,
  };
}

function livePositionsSection(positions: ValuedPosition[]): StatementSection {
  return {
    title: "Pozice",
    columns: [
      { label: "Symbol", kind: "text" },
      { label: "Měna", kind: "text" },
      { label: "Množství", kind: "number", digits: 6 },
      { label: "Ø nákup", kind: "number", digits: 2 },
      { label: "Aktuální cena", kind: "number", digits: 2 },
      { label: "Nákladová cena (CZK)", kind: "money" },
      { label: "Hodnota (CZK)", kind: "money" },
      { label: "Zisk (CZK)", kind: "money" },
      { label: "Zisk (%)", kind: "pct" },
    ],
    rows: positions.map((p) => [
      p.symbol,
      p.currency,
      p.openQuantity,
      p.avgCost,
      p.currentPrice,
      p.costBasisCzk,
      p.marketValueCzk,
      p.unrealizedCzk,
      p.unrealizedPctLocal,
    ]),
  };
}

// Holdings as of a past date, rebuilt from trades (FIFO). No historical per-symbol
// prices are stored, so this lists quantities and cost basis only.
function reconstructedPositionsSection(trades: Trade[], asOf: string): StatementSection {
  const positions = buildPositions(trades.filter((t) => day(t.executed_at) <= asOf)).filter(
    (p) => p.openQuantity > 1e-9,
  );
  return {
    title: "Pozice ke konci měsíce",
    columns: [
      { label: "Symbol", kind: "text" },
      { label: "Měna", kind: "text" },
      { label: "Množství", kind: "number", digits: 6 },
      { label: "Ø nákup", kind: "number", digits: 2 },
      { label: "Nákladová cena (CZK)", kind: "money" },
    ],
    rows: positions.map((p) => [p.symbol, p.currency, p.openQuantity, p.avgCost, p.costBasisCzk]),
    note: "Rekonstruováno z historie obchodů — bez historických cen, jen množství a nákladová cena.",
  };
}

function metalsSection(title: string, holdings: MetalHolding[], data: StatementData, withMarket: boolean) {
  const columns: StatementColumn[] = [
    { label: "Datum nákupu", kind: "date" },
    { label: "Kov", kind: "text" },
    { label: "Popis", kind: "text" },
    { label: "Hmotnost (g)", kind: "number", digits: 2 },
    { label: "Pořizovací cena", kind: "number", digits: 2 },
    { label: "Měna", kind: "text" },
    { label: "Pořizovací cena (CZK)", kind: "money" },
  ];
  if (withMarket) {
    columns.push(
      { label: "Aktuální hodnota (CZK)", kind: "money" },
      { label: "Zisk (CZK)", kind: "money" },
      { label: "Zisk (%)", kind: "pct" },
    );
  }
  const rows = [...holdings]
    .sort((a, b) => (a.purchased_at < b.purchased_at ? -1 : 1))
    .map((h) => {
      const cost = metalCostCzk(h, data.fxRates);
      const row: Cell[] = [
        day(h.purchased_at),
        METAL_LABEL[h.metal],
        h.description,
        h.weight_g,
        h.purchase_price,
        h.currency,
        cost,
      ];
      if (withMarket) {
        const hasSpot = data.spotPerGram.has(h.metal);
        const market = metalMarketCzk(h, data.fxRates, data.spotPerGram);
        row.push(market, hasSpot ? market - cost : null, hasSpot && cost > 0 ? ((market - cost) / cost) * 100 : null);
      }
      return row;
    });
  return { title, columns, rows };
}

const STATUS_LABEL: Record<string, string> = {
  active: "Aktivní",
  repaid: "Splaceno",
  default: "Default",
  delayed: "Zpožděno",
};

function loansSection(title: string, loans: FingoodLoan[], asOf: Date): StatementSection {
  const rows = [...loans]
    .sort((a, b) => (a.invested_at < b.invested_at ? -1 : 1))
    .map((l) => {
      const m = loanMetrics(l, asOf);
      return [
        l.project_name,
        day(l.invested_at),
        Number(l.principal),
        Number(l.interest_rate),
        m.termMonths || null,
        m.maturityDate ? isoDay(m.maturityDate) : null,
        STATUS_LABEL[m.status] ?? m.status,
        m.monthlyInterest,
        m.receivedInterest,
        m.remainingExposure,
      ];
    });
  return {
    title,
    columns: [
      { label: "Projekt", kind: "text" },
      { label: "Datum investice", kind: "date" },
      { label: "Jistina (CZK)", kind: "money" },
      { label: "Sazba hrubá (%)", kind: "number", digits: 2 },
      { label: "Doba (měs.)", kind: "number", digits: 0 },
      { label: "Splatnost", kind: "date" },
      { label: "Stav", kind: "text" },
      { label: "Měsíční úrok čistý (CZK)", kind: "money" },
      { label: "Přijatý úrok (CZK)", kind: "money" },
      { label: "Expozice (CZK)", kind: "money" },
    ],
    rows,
  };
}

function cashflowsSection(title: string, cashflows: FingoodCashflow[]): StatementSection {
  const rows = [...cashflows]
    .sort((a, b) => (a.occurred_at < b.occurred_at ? -1 : 1))
    .map((c) => [
      day(c.occurred_at),
      c.kind === "deposit" ? "Vklad" : "Výběr",
      (c.kind === "deposit" ? 1 : -1) * Number(c.amount),
      c.note,
    ]);
  return {
    title,
    columns: [
      { label: "Datum", kind: "date" },
      { label: "Typ", kind: "text" },
      { label: "Částka (CZK)", kind: "money" },
      { label: "Poznámka", kind: "text" },
    ],
    rows,
  };
}

function realEstateSection(title: string, items: RealEstate[]): StatementSection {
  const rows = items.map((r) => {
    const income = Number(r.monthly_income_czk) || 0;
    const expenses = Number(r.monthly_expenses_czk) || 0;
    return [r.name, r.invested_at ? day(r.invested_at) : null, Number(r.value_czk), income, expenses, income - expenses];
  });
  return {
    title,
    columns: [
      { label: "Název", kind: "text" },
      { label: "Datum investice", kind: "date" },
      { label: "Hodnota (CZK)", kind: "money" },
      { label: "Měsíční příjem (CZK)", kind: "money" },
      { label: "Měsíční výdaje (CZK)", kind: "money" },
      { label: "Čistý příjem / měsíc (CZK)", kind: "money" },
    ],
    rows,
  };
}

// --- Current snapshot -------------------------------------------------------

function buildCurrent(cls: AssetClass, data: StatementData, asOf: Date): Omit<Statement, "cls" | "classLabel" | "period" | "periodLabel" | "asOf"> {
  const notes: string[] = [];
  switch (cls) {
    case "t212": {
      const positions = data.positions.filter((p) => p.assetClass !== "crypto");
      const acc = data.account;
      return {
        stats: [
          { label: "Hodnota účtu", value: acc?.total ?? data.totals.t212ValueCzk, kind: "money" },
          { label: "Investováno", value: acc?.invested ?? null, kind: "money" },
          { label: "Nerealizovaný P/L", value: acc?.ppl ?? null, kind: "money" },
          { label: "Realizovaný P/L", value: acc?.result ?? null, kind: "money" },
          { label: "Volná hotovost", value: acc?.free ?? null, kind: "money" },
          { label: "Dividendy (celkem)", value: acc?.dividends_total ?? null, kind: "money" },
          { label: "Počet pozic", value: positions.length, kind: "number" },
        ],
        sections: [
          livePositionsSection(positions),
          tradesSection("Historie obchodů", classTrades("t212", data.trades)),
          dividendsSection("Dividendy", data.dividends),
        ],
        notes,
      };
    }
    case "crypto": {
      const positions = data.positions.filter((p) => p.assetClass === "crypto");
      const cost = positions.reduce((s, p) => s + p.costBasisCzk, 0);
      const value = data.totals.cryptoValueCzk;
      return {
        stats: [
          { label: "Hodnota", value, kind: "money" },
          { label: "Nákladová cena", value: cost, kind: "money" },
          { label: "Nerealizovaný zisk", value: value - cost, kind: "money" },
          { label: "Zisk (%)", value: cost > 0 ? ((value - cost) / cost) * 100 : null, kind: "pct" },
        ],
        sections: [
          livePositionsSection(positions),
          tradesSection("Historie obchodů", classTrades("crypto", data.trades)),
        ],
        notes,
      };
    }
    case "metals": {
      const cost = data.metals.reduce((s, h) => s + metalCostCzk(h, data.fxRates), 0);
      const value = data.metals.reduce((s, h) => s + metalMarketCzk(h, data.fxRates, data.spotPerGram), 0);
      if (data.spotPerGram.size === 0) notes.push("Bez živého spotu — hodnota je v pořizovací ceně.");
      return {
        stats: [
          { label: "Aktuální hodnota", value, kind: "money" },
          { label: "Pořizovací cena", value: cost, kind: "money" },
          { label: "Zisk", value: value - cost, kind: "money" },
          { label: "Zisk (%)", value: cost > 0 ? ((value - cost) / cost) * 100 : null, kind: "pct" },
        ],
        sections: [metalsSection("Držby", data.metals, data, true)],
        notes,
      };
    }
    case "fingood": {
      const s = fingoodSummary(data.loans, data.cashflows, asOf);
      return {
        stats: [
          { label: "Celková hodnota", value: s.totalValue, kind: "money" },
          { label: "Aktivní expozice", value: s.activeExposure, kind: "money" },
          { label: "Volná hotovost", value: s.freeCash, kind: "money" },
          { label: "Vklady", value: s.deposits, kind: "money" },
          { label: "Přijatý úrok", value: s.interestReceived, kind: "money" },
          { label: "Výběry", value: s.withdrawals, kind: "money" },
        ],
        sections: [
          loansSection("Půjčky", data.loans, asOf),
          cashflowsSection("Vklady a výběry", data.cashflows),
        ],
        notes,
      };
    }
    case "realEstate": {
      const total = data.realEstate.reduce((s, r) => s + Number(r.value_czk), 0);
      const net = data.realEstate.reduce(
        (s, r) => s + (Number(r.monthly_income_czk) || 0) - (Number(r.monthly_expenses_czk) || 0),
        0,
      );
      return {
        stats: [
          { label: "Hodnota nemovitostí", value: total, kind: "money" },
          { label: "Čistý příjem / měsíc", value: net, kind: "money" },
          { label: "Počet položek", value: data.realEstate.length, kind: "number" },
        ],
        sections: [realEstateSection("Nemovitosti", data.realEstate)],
        notes,
      };
    }
  }
}

// --- Monthly ----------------------------------------------------------------

function buildMonth(cls: AssetClass, month: string, data: StatementData, now: Date) {
  const monthStart = `${month}-01`;
  const monthEnd = lastDayOf(month);
  const asOfDay = monthEnd < isoDay(now) ? monthEnd : isoDay(now);
  const asOf = monthEnd < isoDay(now) ? new Date(`${monthEnd}T23:59:59`) : now;
  const inMonth = (iso: string) => day(iso) >= monthStart && day(iso) <= monthEnd;
  const notes: string[] = [];

  // Start = last snapshot before the month, end = last snapshot within it.
  const field = STATEMENT_CLASSES[cls].field;
  const before = data.snapshots.filter((s) => day(s.taken_at) < monthStart);
  const within = data.snapshots.filter((s) => inMonth(s.taken_at));
  const startSnap = before[before.length - 1] ?? null;
  const endSnap = within[within.length - 1] ?? null;
  const startValue = startSnap ? Number(startSnap[field] ?? 0) : 0;
  const endValue = endSnap ? Number(endSnap[field] ?? 0) : null;
  if (!endSnap) notes.push("Pro tento měsíc nejsou snapshoty portfolia — hodnoty na začátku/konci chybí.");

  // New capital put into the class during the month (same logic as the monthly report).
  let netInvested = 0;
  if (cls === "t212" || cls === "crypto") {
    const { deltaByDay } = costBasisDeltas(classTrades(cls, data.trades));
    for (const [d, v] of deltaByDay) if (d >= monthStart && d <= monthEnd) netInvested += v;
  } else if (cls === "metals") {
    netInvested = data.metals
      .filter((h) => inMonth(h.purchased_at))
      .reduce((s, h) => s + metalCostCzk(h, data.fxRates), 0);
  } else if (cls === "fingood") {
    netInvested = data.cashflows
      .filter((c) => inMonth(c.occurred_at))
      .reduce((s, c) => s + (c.kind === "deposit" ? 1 : -1) * Number(c.amount), 0);
  } else {
    netInvested = data.realEstate
      .filter((r) => inMonth(r.invested_at ?? r.created_at))
      .reduce((s, r) => s + Number(r.value_czk), 0);
  }

  // Income earned in the month (dividends / Fingood interest / net rent).
  const monthsBack =
    (now.getFullYear() - Number(month.slice(0, 4))) * 12 + (now.getMonth() - (Number(month.slice(5, 7)) - 1));
  const cf = buildCashflow({
    dividends: data.dividends,
    loans: data.loans,
    realEstate: data.realEstate,
    now,
    historyMonths: Math.max(1, monthsBack),
    projectionMonths: 0,
  });
  const bucket = cf.months.find((m) => m.month === month);

  const change = endValue !== null ? endValue - startValue : null;
  const stats: StatementStat[] = [
    { label: "Hodnota na začátku", value: startValue, kind: "money" },
    { label: "Hodnota na konci", value: endValue, kind: "money" },
    { label: "Změna", value: change, kind: "money" },
    { label: "Změna (%)", value: change !== null && startValue > 0 ? (change / startValue) * 100 : null, kind: "pct" },
    { label: "Nový kapitál", value: netInvested, kind: "money" },
    { label: "Tržní změna", value: change !== null ? change - netInvested : null, kind: "money" },
  ];

  const sections: StatementSection[] = [];
  switch (cls) {
    case "t212": {
      const trades = classTrades("t212", data.trades);
      stats.push({ label: "Dividendy v měsíci", value: bucket?.dividends ?? 0, kind: "money" });
      sections.push(
        tradesSection("Obchody v měsíci", trades.filter((t) => inMonth(t.executed_at))),
        dividendsSection("Dividendy v měsíci", data.dividends.filter((d) => inMonth(d.paid_on))),
        reconstructedPositionsSection(trades, asOfDay),
      );
      notes.push("Množství u pozic nemusí sedět po splitu akcií — vychází z historie obchodů.");
      break;
    }
    case "crypto": {
      const trades = classTrades("crypto", data.trades);
      sections.push(
        tradesSection("Obchody v měsíci", trades.filter((t) => inMonth(t.executed_at))),
        reconstructedPositionsSection(trades, asOfDay),
      );
      break;
    }
    case "metals":
      sections.push(
        metalsSection("Nákupy v měsíci", data.metals.filter((h) => inMonth(h.purchased_at)), data, false),
        metalsSection("Držby ke konci měsíce", data.metals.filter((h) => day(h.purchased_at) <= asOfDay), data, false),
      );
      break;
    case "fingood": {
      stats.push({ label: "Úrok v měsíci", value: bucket?.fingood ?? 0, kind: "money" });
      sections.push(
        cashflowsSection("Vklady a výběry v měsíci", data.cashflows.filter((c) => inMonth(c.occurred_at))),
        loansSection("Nové půjčky v měsíci", data.loans.filter((l) => inMonth(l.invested_at)), asOf),
        loansSection("Půjčky ke konci měsíce", data.loans.filter((l) => day(l.invested_at) <= asOfDay), asOf),
      );
      break;
    }
    case "realEstate":
      stats.push({ label: "Čistý příjem v měsíci", value: bucket?.realEstate ?? 0, kind: "money" });
      sections.push(
        realEstateSection(
          "Nemovitosti ke konci měsíce",
          data.realEstate.filter((r) => day(r.invested_at ?? r.created_at) <= asOfDay),
        ),
      );
      break;
  }

  return { stats, sections, notes, asOfDay };
}

// --- Whole portfolio --------------------------------------------------------

const statValue = (s: Statement, label: string): number | null => {
  const v = s.stats.find((st) => st.label === label)?.value;
  return typeof v === "number" ? v : null;
};
const sum = (xs: (number | null)[]) => xs.reduce<number>((a, x) => a + (x ?? 0), 0);

// Whole-portfolio statement: an overview across classes, then every class's own
// sections (prefixed with the class name). Classes with no value and no records
// are left out so the export isn't padded with empty tables.
function buildAll(period: string, data: StatementData): Omit<Statement, "cls" | "classLabel" | "period" | "periodLabel"> {
  const subs = ASSET_CLASSES.map((c) => buildStatement(c, period, data));
  const notes = [...new Set(subs.flatMap((s) => s.notes.map((n) => `${s.classLabel}: ${n}`)))];
  const sections: StatementSection[] = [];
  let stats: StatementStat[];

  if (period === "now") {
    const t = data.totals;
    const values: Record<AssetClass, number> = {
      t212: t.t212ValueCzk,
      crypto: t.cryptoValueCzk,
      metals: t.metalsValueCzk,
      fingood: t.fingoodValueCzk,
      realEstate: t.realEstateValueCzk,
    };
    const total = t.totalInvestmentsCzk;
    stats = [
      { label: "Celková hodnota", value: total, kind: "money" },
      ...ASSET_CLASSES.map((c): StatementStat => ({ label: STATEMENT_CLASSES[c].label, value: values[c], kind: "money" })),
      { label: "Nerealizovaný zisk (akcie)", value: t.t212Ppl, kind: "money" },
    ];
    sections.push({
      title: "Alokace",
      columns: [
        { label: "Třída", kind: "text" },
        { label: "Hodnota (CZK)", kind: "money" },
        { label: "Podíl (%)", kind: "pct" },
      ],
      rows: [
        ...ASSET_CLASSES.map((c) => [STATEMENT_CLASSES[c].label, values[c], total > 0 ? (values[c] / total) * 100 : null]),
        ["Celkem", total, total > 0 ? 100 : null],
      ],
    });
  } else {
    const start = subs.map((s) => statValue(s, "Hodnota na začátku"));
    const end = subs.map((s) => statValue(s, "Hodnota na konci"));
    const invested = subs.map((s) => statValue(s, "Nový kapitál"));
    const hasEnd = end.some((v) => v !== null);
    const startTotal = sum(start);
    const endTotal = hasEnd ? sum(end) : null;
    const change = endTotal !== null ? endTotal - startTotal : null;
    const investedTotal = sum(invested);
    const income = sum(
      subs.flatMap((s) => [
        statValue(s, "Dividendy v měsíci"),
        statValue(s, "Úrok v měsíci"),
        statValue(s, "Čistý příjem v měsíci"),
      ]),
    );
    stats = [
      { label: "Hodnota na začátku", value: startTotal, kind: "money" },
      { label: "Hodnota na konci", value: endTotal, kind: "money" },
      { label: "Změna", value: change, kind: "money" },
      { label: "Změna (%)", value: change !== null && startTotal > 0 ? (change / startTotal) * 100 : null, kind: "pct" },
      { label: "Nový kapitál", value: investedTotal, kind: "money" },
      { label: "Tržní změna", value: change !== null ? change - investedTotal : null, kind: "money" },
      { label: "Příjmy v měsíci", value: income, kind: "money" },
    ];
    const row = (label: string, s: number | null, e: number | null, inv: number | null): Cell[] => {
      const ch = e !== null && s !== null ? e - s : null;
      return [label, s, e, ch, ch !== null && s ? (ch / s) * 100 : null, inv, ch !== null ? ch - (inv ?? 0) : null];
    };
    sections.push({
      title: "Přehled tříd",
      columns: [
        { label: "Třída", kind: "text" },
        { label: "Začátek (CZK)", kind: "money" },
        { label: "Konec (CZK)", kind: "money" },
        { label: "Změna (CZK)", kind: "money" },
        { label: "Změna (%)", kind: "pct" },
        { label: "Nový kapitál (CZK)", kind: "money" },
        { label: "Tržní změna (CZK)", kind: "money" },
      ],
      rows: [
        ...subs.map((s, i) => row(s.classLabel, start[i], end[i], invested[i])),
        row("Celkem", startTotal, endTotal, investedTotal),
      ],
    });
  }

  for (const s of subs) {
    const value = statValue(s, period === "now" ? s.stats[0].label : "Hodnota na konci") ?? 0;
    const hasRows = s.sections.some((sec) => sec.rows.length > 0);
    if (value === 0 && !hasRows) continue;
    sections.push(...s.sections.map((sec) => ({ ...sec, title: `${s.classLabel} – ${sec.title}` })));
  }

  return { asOf: subs[0].asOf, stats, sections, notes };
}

export function buildStatement(cls: StatementClass, period: string, data: StatementData): Statement {
  const now = data.now ?? new Date();
  const head = { cls, classLabel: STATEMENT_CLASSES[cls].label, period };
  if (cls === "all") {
    return { ...head, periodLabel: period === "now" ? "Aktuální stav" : monthLabel(period), ...buildAll(period, data) };
  }
  if (period === "now") {
    return { ...head, periodLabel: "Aktuální stav", asOf: isoDay(now), ...buildCurrent(cls, data, now) };
  }
  const { asOfDay, ...rest } = buildMonth(cls, period, data, now);
  return { ...head, periodLabel: monthLabel(period), asOf: asOfDay, ...rest };
}

/** Suggested filename (without extension), e.g. "portus-t212-2026-09". */
export function statementFilename(s: Statement): string {
  return `portus-${STATEMENT_CLASSES[s.cls].slug}-${s.period === "now" ? s.asOf : s.period}`;
}

// --- CSV --------------------------------------------------------------------

// Czech Excel flavour (as ExportPositionsButton): ";" separator, comma decimals,
// dd.mm.yyyy dates, UTF-8 BOM, CRLF. Sections are separated by an empty line.
function csvCell(value: Cell, kind: CellKind, digits = 2): string {
  if (value === null || value === undefined || value === "") return "";
  let out: string;
  if (typeof value === "number") {
    const d = kind === "money" || kind === "pct" ? 2 : digits;
    out = Number.isFinite(value) ? value.toFixed(d).replace(".", ",") : "";
  } else if (kind === "date" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const [y, m, dd] = value.slice(0, 10).split("-");
    out = `${dd}.${m}.${y}`;
  } else {
    out = value;
  }
  return /[";\r\n]/.test(out) ? `"${out.replace(/"/g, '""')}"` : out;
}

export function statementToCsv(s: Statement): string {
  const lines: string[] = [
    `Portus – výpis;${csvCell(s.classLabel, "text")}`,
    `Období;${csvCell(s.periodLabel, "text")}`,
    `Ke dni;${csvCell(s.asOf, "date")}`,
    "",
    "Souhrn",
    ...s.stats.map((st) => `${csvCell(st.label, "text")};${csvCell(st.value, st.kind, 0)}`),
  ];
  for (const sec of s.sections) {
    lines.push("", csvCell(sec.title, "text"));
    lines.push(sec.columns.map((c) => csvCell(c.label, "text")).join(";"));
    for (const row of sec.rows) {
      lines.push(row.map((v, i) => csvCell(v, sec.columns[i].kind, sec.columns[i].digits)).join(";"));
    }
    if (sec.rows.length === 0) lines.push("(žádné záznamy)");
    if (sec.note) lines.push(csvCell(sec.note, "text"));
  }
  if (s.notes.length) lines.push("", ...s.notes.map((n) => csvCell(n, "text")));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
