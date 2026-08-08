import { describe, it, expect } from "vitest";
import { buildValueHistory, type HistoryInputs } from "../history";
import type { Trade, MetalHolding, FingoodLoan, FingoodCashflow } from "../types";

const fx = new Map<string, number>([
  ["USD", 21],
  ["EUR", 25],
  ["GBP", 28],
]);

function trade(p: Partial<Trade>): Trade {
  return {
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
    fx_rate_czk: 21,
    executed_at: "2024-01-10T00:00:00Z",
    created_at: "2024-01-10T00:00:00Z",
    ...p,
  };
}

function baseInputs(
  over: Omit<Partial<HistoryInputs>, "current"> & { current?: Partial<HistoryInputs["current"]> } = {},
): HistoryInputs {
  const { current, ...rest } = over;
  return {
    trades: [],
    metals: [],
    loans: [],
    cashflows: [],
    realEstate: [],
    snapshots: [],
    fxRates: fx,
    ...rest,
    current: { t212: 0, crypto: 0, metals: 0, fingood: 0, realEstate: 0, ...current },
  };
}

const byDate = <T extends { date: string }>(series: T[], d: string): T =>
  series.find((p) => p.date === d)!;
const last = <T,>(a: T[]) => a[a.length - 1];

describe("buildValueHistory — per-asset assignment", () => {
  it("routes each trade to the right line and nowhere else", () => {
    const series = buildValueHistory(
      baseInputs({
        trades: [
          trade({ symbol: "AAPL", asset_class: "equity", executed_at: "2024-01-10T00:00:00Z" }),
          trade({
            symbol: "BTC",
            asset_class: "crypto",
            currency: "CZK",
            fx_rate_czk: 1,
            quantity: 0.01,
            price: 1_000_000,
            executed_at: "2024-03-01T00:00:00Z",
          }),
        ],
        current: { t212: 999, crypto: 888, metals: 0, fingood: 0 },
      }),
    );

    const jan = byDate(series, "2024-01-10");
    expect(jan.t212).toBe(2100); // 1 × 100 USD × 21
    expect(jan.crypto).toBeUndefined(); // crypto not acquired yet → its line starts later
    expect(jan.metals).toBeUndefined();

    const mar = byDate(series, "2024-03-01");
    expect(mar.crypto).toBe(10000); // 0.01 × 1,000,000 CZK
    expect(mar.t212).toBe(2100); // unchanged by the crypto trade
  });
});

describe("buildValueHistory — cost basis stays non-negative on sells", () => {
  it("uses average-cost basis, not net invested (never goes to 0 while holding)", () => {
    const series = buildValueHistory(
      baseInputs({
        trades: [
          trade({ quantity: 2, price: 100, currency: "CZK", fx_rate_czk: 1, executed_at: "2024-01-10T00:00:00Z" }),
          // sell 1 at a higher price — net invested would drop to 0/negative,
          // but cost basis of the remaining share is still 100.
          trade({ side: "sell", quantity: 1, price: 300, currency: "CZK", fx_rate_czk: 1, executed_at: "2024-02-10T00:00:00Z" }),
        ],
        current: { t212: 500, crypto: 0, metals: 0, fingood: 0 },
      }),
    );
    expect(byDate(series, "2024-01-10").t212).toBe(200); // 2 × 100
    expect(byDate(series, "2024-02-10").t212).toBe(100); // remaining 1 share at avg cost 100
  });
});

describe("buildValueHistory — metals currency conversion (the bug)", () => {
  it("converts EUR purchase price to CZK, not treats it as CZK", () => {
    const gold: MetalHolding = {
      id: "g1",
      metal: "gold",
      description: "coin",
      weight_g: 10,
      purchase_price: 100, // EUR
      currency: "EUR",
      purchased_at: "2024-06-01",
      note: null,
      created_at: "2024-06-01T00:00:00Z",
    };
    const series = buildValueHistory(
      baseInputs({ metals: [gold], current: { t212: 0, crypto: 0, metals: 2000, fingood: 0 } }),
    );
    const jun = byDate(series, "2024-06-01");
    expect(jun.metals).toBe(2500); // 100 EUR × 25 — NOT 100
  });
});

describe("buildValueHistory — endpoints & fingood", () => {
  it("last point equals current market values", () => {
    const series = buildValueHistory(
      baseInputs({
        trades: [trade({})],
        current: { t212: 3000, crypto: 0, metals: 0, fingood: 0 },
      }),
    );
    expect(last(series).t212).toBe(3000);
  });

  it("fingood value = deposits − withdrawals + accrued interest, exact", () => {
    const loan: FingoodLoan = {
      id: "l1",
      project_name: "P",
      project_id: null,
      principal: 12000,
      interest_rate: 12, // → 120 CZK/month
      invested_at: "2024-02-01",
      term_months: 12,
      status: "active",
      note: null,
      created_at: "2024-02-01T00:00:00Z",
    };
    const dep: FingoodCashflow = {
      id: "c1",
      kind: "deposit",
      amount: 12000,
      occurred_at: "2024-02-01",
      note: null,
      created_at: "2024-02-01T00:00:00Z",
    };
    const series = buildValueHistory(
      baseInputs({
        loans: [loan],
        cashflows: [dep],
        current: { t212: 0, crypto: 0, metals: 0, fingood: 0 },
      }),
    );
    // On invest day: 0 whole months elapsed → interest 0, value = deposit.
    expect(byDate(series, "2024-02-01").fingood).toBe(12000);
    // No t212 activity → its line hasn't started.
    expect(byDate(series, "2024-02-01").t212).toBeUndefined();
  });
});
