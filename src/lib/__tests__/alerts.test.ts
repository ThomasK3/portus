import { describe, it, expect } from "vitest";
import { buildAlerts } from "../alerts";
import type { FingoodLoan, PortfolioSnapshot } from "../types";

const now = new Date("2026-09-24T12:00:00Z");

const loan = (over: Partial<FingoodLoan>): FingoodLoan => ({
  id: "l1",
  project_name: "Projekt",
  project_id: null,
  principal: 50_000,
  interest_rate: 12,
  invested_at: "2026-01-01",
  term_months: 12,
  status: "active",
  note: null,
  created_at: "2026-01-01",
  ...over,
});

const snap = (taken_at: string, total: number): PortfolioSnapshot => ({
  id: taken_at,
  taken_at,
  total_value_czk: total,
  t212_value_czk: 0,
  crypto_value_czk: 0,
  fingood_value_czk: 0,
  metals_value_czk: 0,
  real_estate_value_czk: 0,
  cash_czk: 0,
  total_cost_basis_czk: 0,
});

describe("buildAlerts", () => {
  it("flags a defaulted loan as critical", () => {
    const alerts = buildAlerts({
      loans: [loan({ status: "default" })],
      syncStates: [],
      snapshots: [],
      now,
    });
    expect(alerts.some((a) => a.severity === "critical" && a.id.startsWith("fingood-default"))).toBe(true);
  });

  it("warns on upcoming maturity within the window, not far out", () => {
    const soon = buildAlerts({
      loans: [loan({ invested_at: "2025-09-30", term_months: 12 })], // matures 2026-09-30 (~6 days)
      syncStates: [],
      snapshots: [],
      now,
    });
    expect(soon.some((a) => a.id.startsWith("fingood-maturity"))).toBe(true);

    const far = buildAlerts({
      loans: [loan({ invested_at: "2026-06-01", term_months: 12 })], // matures 2027-06 (far)
      syncStates: [],
      snapshots: [],
      now,
    });
    expect(far.some((a) => a.id.startsWith("fingood-maturity"))).toBe(false);
  });

  it("flags an overdue loan still marked active", () => {
    const alerts = buildAlerts({
      loans: [loan({ invested_at: "2025-09-01", term_months: 12 })], // matured 2026-09-01
      syncStates: [],
      snapshots: [],
      now,
    });
    expect(alerts.some((a) => a.id.startsWith("fingood-overdue"))).toBe(true);
  });

  it("flags stale sync and sync errors", () => {
    const alerts = buildAlerts({
      loans: [],
      syncStates: [
        { source: "t212", last_synced_at: "2026-09-20T12:00:00Z", last_error: null }, // 4 days
        { source: "coinmate", last_synced_at: "2026-09-24T10:00:00Z", last_error: "boom" },
      ],
      snapshots: [],
      now,
    });
    expect(alerts.some((a) => a.id === "sync-stale-t212")).toBe(true);
    expect(alerts.some((a) => a.id === "sync-error-coinmate")).toBe(true);
  });

  it("flags a big day-over-day move and sorts critical first", () => {
    const alerts = buildAlerts({
      loans: [loan({ status: "default" })],
      syncStates: [],
      snapshots: [snap("2026-09-23", 100_000), snap("2026-09-24", 108_000)], // +8%
      now,
    });
    expect(alerts.some((a) => a.id.startsWith("move-"))).toBe(true);
    expect(alerts[0].severity).toBe("critical"); // sorted: critical before info
  });
});
