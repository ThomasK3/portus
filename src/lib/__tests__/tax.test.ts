import { describe, it, expect } from "vitest";
import { buildTaxReport, realizedPieces } from "../tax";
import type { Trade } from "../types";

let seq = 0;
const trade = (over: Partial<Trade>): Trade => ({
  id: `t${seq++}`,
  source: "t212",
  external_id: null,
  symbol: "AAPL",
  asset_class: "equity",
  side: "buy",
  quantity: 1,
  price: 100,
  currency: "CZK",
  fee: 0,
  fx_rate_czk: 1,
  executed_at: "2024-01-01T00:00:00Z",
  created_at: "2024-01-01T00:00:00Z",
  ...over,
});

describe("tax — realized pieces & tests", () => {
  it("matches FIFO and splits by the 3-year time test", () => {
    const trades = [
      trade({ side: "buy", quantity: 500, price: 100, executed_at: "2020-01-01T00:00:00Z" }),
      trade({ side: "buy", quantity: 500, price: 200, executed_at: "2024-01-01T00:00:00Z" }),
      trade({ side: "sell", quantity: 1000, price: 300, executed_at: "2026-06-01T00:00:00Z" }),
    ];
    const r = buildTaxReport({ year: 2026, trades, dividends: [], loans: [], realEstate: [], now: new Date("2026-09-24") });
    // gross = 1000*300 = 300000 > 100k → value test does not exempt.
    expect(r.securities.valueTestExempt).toBe(false);
    // lot1 (500 held >3y): gain (300-100)*500 = 100000 exempt by time.
    expect(r.securities.exemptTimeGainCzk).toBeCloseTo(100_000, 0);
    // lot2 (500 held <3y): gain (300-200)*500 = 50000 taxable.
    expect(r.securities.taxableGainCzk).toBeCloseTo(50_000, 0);
  });

  it("applies the 100k value test → nothing taxable", () => {
    const trades = [
      trade({ side: "buy", quantity: 10, price: 100, executed_at: "2024-01-01T00:00:00Z" }),
      trade({ side: "sell", quantity: 10, price: 150, executed_at: "2026-06-01T00:00:00Z" }),
    ];
    const r = buildTaxReport({ year: 2026, trades, dividends: [], loans: [], realEstate: [], now: new Date("2026-09-24") });
    expect(r.securities.grossSaleCzk).toBe(1500);
    expect(r.securities.valueTestExempt).toBe(true);
    expect(r.securities.taxableGainCzk).toBe(0);
    expect(r.securities.totalGainCzk).toBe(500);
  });

  it("keeps crypto in its own bucket", () => {
    const trades = [
      trade({ symbol: "BTC", asset_class: "crypto", side: "buy", quantity: 1, price: 1_000_000, executed_at: "2026-01-01T00:00:00Z" }),
      trade({ symbol: "BTC", asset_class: "crypto", side: "sell", quantity: 1, price: 1_200_000, executed_at: "2026-06-01T00:00:00Z" }),
    ];
    const r = buildTaxReport({ year: 2026, trades, dividends: [], loans: [], realEstate: [], now: new Date("2026-09-24") });
    expect(r.securities.sales).toHaveLength(0);
    expect(r.crypto.totalGainCzk).toBeCloseTo(200_000, 0);
    expect(r.crypto.valueTestExempt).toBe(false); // 1.2M > 100k
  });

  it("subtracts fees from gain", () => {
    const pieces = realizedPieces([
      trade({ side: "buy", quantity: 10, price: 100, fee: 10, executed_at: "2024-01-01T00:00:00Z" }),
      trade({ side: "sell", quantity: 10, price: 150, fee: 10, executed_at: "2026-06-01T00:00:00Z" }),
    ]);
    // cost = 10*100 + 10 = 1010; proceeds = 10*150 - 10 = 1490; gain = 480.
    expect(pieces).toHaveLength(1);
    expect(pieces[0].gainCzk).toBeCloseTo(480, 6);
  });

  it("sums dividends for the year only", () => {
    const div = (paid_on: string, amount: number) => ({
      id: paid_on,
      ticker: "MSFT",
      amount,
      currency: "CZK",
      quantity: null,
      gross_per_share: null,
      paid_on,
      created_at: paid_on,
    });
    const r = buildTaxReport({
      year: 2026,
      trades: [],
      dividends: [div("2026-03-01", 100), div("2026-07-01", 50), div("2025-05-01", 999)],
      loans: [],
      realEstate: [],
      now: new Date("2026-09-24"),
    });
    expect(r.dividendsCzk).toBe(150);
  });
});
