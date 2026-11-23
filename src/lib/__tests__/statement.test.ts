import { describe, it, expect } from "vitest";
import { buildStatement, exportPeriods, parsePeriod, statementToCsv, type StatementData } from "../statement";
import type { Trade, PortfolioSnapshot, FingoodCashflow } from "../types";

const now = new Date("2026-10-12T12:00:00");

const trade = (over: Partial<Trade>): Trade => ({
  id: Math.random().toString(),
  source: "t212",
  external_id: null,
  symbol: "AAPL",
  asset_class: "equity",
  side: "buy",
  quantity: 1,
  price: 100,
  currency: "USD",
  fee: 0,
  fx_rate_czk: 20,
  executed_at: "2026-09-10T10:00:00Z",
  created_at: "2026-09-10",
  ...over,
});

const snap = (taken_at: string, t212: number): PortfolioSnapshot => ({
  id: taken_at,
  taken_at,
  total_value_czk: t212,
  t212_value_czk: t212,
  crypto_value_czk: 0,
  fingood_value_czk: 0,
  metals_value_czk: 0,
  real_estate_value_czk: 0,
  cash_czk: 0,
  total_cost_basis_czk: 0,
});

const data = (over: Partial<StatementData> = {}): StatementData => ({
  trades: [],
  metals: [],
  loans: [],
  cashflows: [],
  realEstate: [],
  dividends: [],
  snapshots: [],
  account: null,
  positions: [],
  totals: {
    t212ValueCzk: 0,
    t212Ppl: 0,
    cryptoValueCzk: 0,
    fingoodValueCzk: 0,
    metalsValueCzk: 0,
    realEstateValueCzk: 0,
    equityCostBasisCzk: 0,
    totalInvestmentsCzk: 0,
  },
  fxRates: new Map([["CZK", 1]]),
  spotPerGram: new Map(),
  now,
  ...over,
});

describe("parsePeriod", () => {
  it("accepts now and YYYY-MM, rejects junk", () => {
    expect(parsePeriod(undefined)).toBe("now");
    expect(parsePeriod("2026-09")).toBe("2026-09");
    expect(parsePeriod("2026-13")).toBeNull();
    expect(parsePeriod("x")).toBeNull();
  });
});

describe("exportPeriods", () => {
  it("lists now + distinct past months, newest first, no future", () => {
    const p = exportPeriods(["2026-08-01", "2026-09-15", "2026-09-30T10:00:00Z", "2026-11-01"], now);
    expect(p.map((x) => x.value)).toEqual(["now", "2026-09", "2026-08"]);
    expect(p[1].label).toBe("Září 2026");
  });
});

describe("buildStatement monthly", () => {
  const d = data({
    trades: [
      trade({ executed_at: "2026-08-05T10:00:00Z", quantity: 2 }), // 2×100×20 = 4000
      trade({ executed_at: "2026-09-10T10:00:00Z", quantity: 1 }), // +2000 in Sept
      trade({ executed_at: "2026-09-20T10:00:00Z", asset_class: "crypto", symbol: "BTC" }),
    ],
    snapshots: [snap("2026-08-31", 4500), snap("2026-09-30T22:00:00Z", 7000)],
  });

  it("uses snapshots for start/end and separates new capital", () => {
    const s = buildStatement("t212", "2026-09", d);
    const stat = (l: string) => s.stats.find((x) => x.label === l)?.value;
    expect(s.asOf).toBe("2026-09-30");
    expect(stat("Hodnota na začátku")).toBe(4500);
    expect(stat("Hodnota na konci")).toBe(7000);
    expect(stat("Nový kapitál")).toBe(2000);
    expect(stat("Tržní změna")).toBe(500);
  });

  it("lists only the class's trades in the month and month-end holdings", () => {
    const s = buildStatement("t212", "2026-09", d);
    const trades = s.sections.find((x) => x.title === "Obchody v měsíci")!;
    expect(trades.rows).toHaveLength(1);
    const pos = s.sections.find((x) => x.title === "Pozice ke konci měsíce")!;
    expect(pos.rows[0][0]).toBe("AAPL");
    expect(pos.rows[0][2]).toBe(3);
  });

  it("fingood: deposits in month count as new capital", () => {
    const cf: FingoodCashflow[] = [
      { id: "1", kind: "deposit", amount: 10_000, occurred_at: "2026-09-02", note: null, created_at: "" },
      { id: "2", kind: "withdrawal", amount: 1_000, occurred_at: "2026-09-25", note: "a;b", created_at: "" },
    ];
    const s = buildStatement("fingood", "2026-09", data({ cashflows: cf }));
    expect(s.stats.find((x) => x.label === "Nový kapitál")?.value).toBe(9000);
    expect(s.notes.some((n) => n.includes("snapshoty"))).toBe(true);
  });
});

describe("statementToCsv", () => {
  it("writes Czech Excel CSV with BOM, ; separator, comma decimals and quoting", () => {
    const cf: FingoodCashflow[] = [
      { id: "1", kind: "deposit", amount: 1234.5, occurred_at: "2026-09-02", note: 'pozn; "x"', created_at: "" },
    ];
    const csv = statementToCsv(buildStatement("fingood", "now", data({ cashflows: cf })));
    expect(csv.startsWith("﻿Portus – výpis;Fingood")).toBe(true);
    expect(csv).toContain('02.09.2026;Vklad;1234,50;"pozn; ""x"""');
    expect(csv).toContain("Celková hodnota;1234,50");
  });
});

describe("buildStatement whole portfolio", () => {
  const d = data({
    trades: [
      trade({ executed_at: "2026-08-05T10:00:00Z", quantity: 2 }),
      trade({ executed_at: "2026-09-10T10:00:00Z", quantity: 1 }),
    ],
    snapshots: [snap("2026-08-31", 4500), snap("2026-09-30T22:00:00Z", 7000)],
    totals: {
      t212ValueCzk: 6000,
      t212Ppl: 0,
      cryptoValueCzk: 2000,
      fingoodValueCzk: 0,
      metalsValueCzk: 2000,
      realEstateValueCzk: 0,
      equityCostBasisCzk: 0,
      totalInvestmentsCzk: 10_000,
    },
  });

  it("now: allocation table and only non-empty class sections", () => {
    const s = buildStatement("all", "now", d);
    expect(s.classLabel).toBe("Celé portfolio");
    expect(s.stats[0].value).toBe(10_000);
    const alloc = s.sections.find((x) => x.title === "Alokace")!;
    expect(alloc.rows.find((r) => r[0] === "Trading 212")?.[2]).toBe(60);
    expect(alloc.rows.at(-1)).toEqual(["Celkem", 10_000, 100]);
    expect(s.sections.some((x) => x.title === "Trading 212 – Historie obchodů")).toBe(true);
    expect(s.sections.some((x) => x.title.startsWith("Nemovitosti –"))).toBe(false);
  });

  it("month: sums class start/end and new capital", () => {
    const s = buildStatement("all", "2026-09", d);
    const stat = (l: string) => s.stats.find((x) => x.label === l)?.value;
    expect(s.asOf).toBe("2026-09-30");
    expect(stat("Hodnota na začátku")).toBe(4500);
    expect(stat("Hodnota na konci")).toBe(7000);
    expect(stat("Nový kapitál")).toBe(2000);
    expect(stat("Tržní změna")).toBe(500);
    expect(s.sections[0].title).toBe("Přehled tříd");
    expect(s.sections.some((x) => x.title === "Trading 212 – Obchody v měsíci")).toBe(true);
  });

  it("CSV uses portfolio filename label", () => {
    const csv = statementToCsv(buildStatement("all", "now", d));
    expect(csv.startsWith("﻿Portus – výpis;Celé portfolio")).toBe(true);
  });
});
