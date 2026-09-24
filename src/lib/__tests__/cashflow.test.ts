import { describe, it, expect } from "vitest";
import { buildCashflow } from "../cashflow";
import type { FingoodLoan, RealEstate, T212DividendRow } from "../types";

const now = new Date("2026-06-15T12:00:00Z");

const dividend = (paid_on: string, amount: number): T212DividendRow => ({
  id: paid_on + amount,
  ticker: "AAPL",
  amount,
  currency: "CZK",
  quantity: null,
  gross_per_share: null,
  paid_on,
  created_at: paid_on,
});

const loan = (over: Partial<FingoodLoan>): FingoodLoan => ({
  id: "l1",
  project_name: "P",
  project_id: null,
  principal: 100_000,
  interest_rate: 12, // 12% p.a. gross → 1000/mo gross → 910/mo net (9% fee)
  invested_at: "2026-01-01",
  term_months: 12,
  status: "active",
  note: null,
  created_at: "2026-01-01",
  ...over,
});

const property = (over: Partial<RealEstate>): RealEstate => ({
  id: "r1",
  name: "Byt",
  value_czk: 5_000_000,
  invested_at: "2026-01-01",
  monthly_income_czk: 15_000,
  monthly_expenses_czk: 3_000,
  note: null,
  created_at: "2026-01-01",
  ...over,
});

describe("buildCashflow", () => {
  it("buckets dividends by paid month", () => {
    const { months } = buildCashflow({
      dividends: [dividend("2026-05-10", 500), dividend("2026-05-20", 300)],
      loans: [],
      realEstate: [],
      now,
    });
    const may = months.find((m) => m.month === "2026-05");
    expect(may?.dividends).toBe(800);
  });

  it("spreads fingood interest at 9% net fee, one bucket per month", () => {
    const { months } = buildCashflow({
      dividends: [],
      loans: [loan({})],
      realEstate: [],
      now,
    });
    // gross monthly = 100000*0.12/12 = 1000; net = 910.
    const feb = months.find((m) => m.month === "2026-02");
    expect(feb?.fingood).toBeCloseTo(910, 5);
    // Realized months (Feb–Jun anniversaries) are non-future; later ones project.
    const dec = months.find((m) => m.month === "2026-12");
    expect(dec?.future).toBe(true);
    expect(dec?.fingood).toBeCloseTo(910, 5);
  });

  it("recurs real-estate net income every month", () => {
    const { months, summary } = buildCashflow({
      dividends: [],
      loans: [],
      realEstate: [property({})],
      now,
    });
    const apr = months.find((m) => m.month === "2026-04");
    expect(apr?.realEstate).toBe(12_000); // 15000 − 3000
    // 12 realized months of net rent.
    expect(summary.last12Total).toBeCloseTo(12_000 * 6, 0); // Jan–Jun realized within window
  });

  it("marks future months and keeps this month realized", () => {
    const { months } = buildCashflow({
      dividends: [],
      loans: [],
      realEstate: [property({})],
      now,
    });
    expect(months.find((m) => m.month === "2026-06")?.future).toBe(false);
    expect(months.find((m) => m.month === "2026-07")?.future).toBe(true);
  });
});
