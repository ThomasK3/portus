import type { FingoodLoan, PortfolioSnapshot } from "./types";
import { loanMetrics } from "./fingood";
import { fmtMoney, fmtDate } from "./format";

// In-app alerts, derived purely from data we already have — no config, no new
// tables. Each alert reflects a live condition and clears itself once the condition
// passes (loan matures, sync succeeds, move fades from the last two snapshots), so
// there's nothing to dismiss or persist.

export type AlertSeverity = "critical" | "warn" | "info";

export interface Alert {
  id: string; // stable per condition
  severity: AlertSeverity;
  title: string;
  detail?: string;
  href?: string;
}

export interface AlertSyncState {
  source: string;
  last_synced_at: string | null;
  last_error: string | null;
}

export interface AlertInputs {
  loans: FingoodLoan[];
  syncStates: AlertSyncState[];
  snapshots: PortfolioSnapshot[]; // chronological (ascending)
  now?: Date;
}

const DAY_MS = 86_400_000;
const MATURITY_WINDOW_DAYS = 21;
const SYNC_STALE_HOURS = 48;
const BIG_MOVE_PCT = 5;

const SOURCE_LABEL: Record<string, string> = {
  t212: "Trading 212",
  coinmate: "Coinmate",
};

const RANK: Record<AlertSeverity, number> = { critical: 0, warn: 1, info: 2 };

export function buildAlerts(input: AlertInputs): Alert[] {
  const now = input.now ?? new Date();
  const alerts: Alert[] = [];

  // Fingood: upcoming maturity + problem statuses.
  for (const loan of input.loans) {
    const m = loanMetrics(loan, now);

    if (loan.status === "delayed") {
      alerts.push({
        id: `fingood-delayed-${loan.id}`,
        severity: "warn",
        title: "Fingood: půjčka v prodlení",
        detail: `${loan.project_name} · expozice ${fmtMoney(m.remainingExposure)}`,
        href: "/fingood",
      });
    } else if (loan.status === "default") {
      alerts.push({
        id: `fingood-default-${loan.id}`,
        severity: "critical",
        title: "Fingood: půjčka v defaultu",
        detail: `${loan.project_name} · ohrožená jistina ${fmtMoney(m.remainingExposure)}`,
        href: "/fingood",
      });
    } else if (loan.status === "active" && m.maturityDate) {
      const days = (m.maturityDate.getTime() - now.getTime()) / DAY_MS;
      if (days >= 0 && days <= MATURITY_WINDOW_DAYS) {
        alerts.push({
          id: `fingood-maturity-${loan.id}`,
          severity: "warn",
          title: "Fingood: blíží se splatnost",
          detail: `${loan.project_name} · ${fmtDate(m.maturityDate)} · vrací se ${fmtMoney(loan.principal)}`,
          href: "/fingood",
        });
      } else if (days < 0) {
        alerts.push({
          id: `fingood-overdue-${loan.id}`,
          severity: "info",
          title: "Fingood: půjčka po splatnosti",
          detail: `${loan.project_name} · splatnost ${fmtDate(m.maturityDate)} — ověř vrácení jistiny a aktualizuj stav`,
          href: "/fingood",
        });
      }
    }
  }

  // Sync health — a source that hasn't synced in 2 days, or reported an error.
  for (const s of input.syncStates) {
    const label = SOURCE_LABEL[s.source] ?? s.source;
    if (s.last_error) {
      alerts.push({
        id: `sync-error-${s.source}`,
        severity: "warn",
        title: `${label}: poslední sync hlásil chybu`,
        detail: s.last_error,
        href: "/settings",
      });
    }
    if (s.last_synced_at) {
      const hours = (now.getTime() - new Date(s.last_synced_at).getTime()) / 3_600_000;
      if (hours > SYNC_STALE_HOURS) {
        alerts.push({
          id: `sync-stale-${s.source}`,
          severity: "warn",
          title: `${label}: data se ${Math.floor(hours / 24)} dní neaktualizovala`,
          detail: `Naposledy ${fmtDate(s.last_synced_at)}. Zkus ruční synchronizaci.`,
          href: "/settings",
        });
      }
    }
  }

  // Big day-over-day move from the last two snapshots.
  if (input.snapshots.length >= 2) {
    const prev = input.snapshots[input.snapshots.length - 2];
    const curr = input.snapshots[input.snapshots.length - 1];
    if (prev.total_value_czk > 0) {
      const pct = ((curr.total_value_czk - prev.total_value_czk) / prev.total_value_czk) * 100;
      if (Math.abs(pct) >= BIG_MOVE_PCT) {
        alerts.push({
          id: `move-${curr.taken_at}`,
          severity: "info",
          title: `Portfolio ${pct > 0 ? "+" : ""}${pct.toFixed(1)} % za den`,
          detail: `Ke dni ${fmtDate(curr.taken_at)}.`,
        });
      }
    }
  }

  return alerts.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}
