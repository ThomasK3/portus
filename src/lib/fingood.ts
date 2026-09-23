import type { FingoodLoan, FingoodCashflow, LoanStatus } from "./types";

// Fingood takes a 9% fee out of the yield (interest); the entered rate is gross.
export const FINGOOD_YIELD_FEE = 0.09;

// Fingood P2B loans (spec §2.3): a loan, not a priced asset. Bullet loan — interest
// accrues monthly, principal returns at maturity. Everything is derived from the
// loan parameters; there is no manual payment entry.
//
// Two derived concepts avoid double-counting recycled capital:
//   - A loan auto-becomes "repaid" once its term elapses (effectiveStatus).
//   - Portfolio value = external deposits + interest received − withdrawals.
//     Reinvesting returned principal is internal, so it never counts as new capital.

export interface LoanMetrics {
  monthsElapsed: number;
  termMonths: number;
  monthlyInterest: number;
  receivedInterest: number;
  expectedTotalInterest: number;
  repaidPrincipal: number;
  remainingExposure: number;
  maturityDate: Date | null;
  progressPct: number;
  status: LoanStatus; // effective status
  autoRepaid: boolean; // true when term elapsed flipped it to repaid
}

export function monthsBetween(from: Date, to: Date): number {
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months -= 1;
  return Math.max(0, months);
}

function addMonths(d: Date, months: number): Date {
  const r = new Date(d);
  r.setMonth(r.getMonth() + months);
  return r;
}

export function maturityDate(loan: FingoodLoan): Date | null {
  return loan.term_months ? addMonths(new Date(loan.invested_at), loan.term_months) : null;
}

/**
 * Effective status: an 'active' loan whose term has elapsed is treated as 'repaid'
 * automatically. Explicit 'delayed'/'default'/'repaid' are left as-is.
 */
export function effectiveStatus(loan: FingoodLoan, now: Date = new Date()): LoanStatus {
  if (loan.status !== "active") return loan.status;
  const maturity = maturityDate(loan);
  return maturity && now >= maturity ? "repaid" : "active";
}

export function loanMetrics(loan: FingoodLoan, now: Date = new Date()): LoanMetrics {
  const term = loan.term_months ?? 0;
  const invested = new Date(loan.invested_at);
  const elapsedRaw = monthsBetween(invested, now);
  const monthsElapsed = term > 0 ? Math.min(elapsedRaw, term) : elapsedRaw;

  const status = effectiveStatus(loan, now);
  const autoRepaid = status === "repaid" && loan.status === "active";

  // interest_rate is the project's gross rate; Fingood takes a 9% fee from the
  // yield, so the interest actually received is the gross × 0.91.
  const grossMonthly = (loan.principal * (loan.interest_rate / 100)) / 12;
  const monthlyInterest = grossMonthly * (1 - FINGOOD_YIELD_FEE);
  const effectiveMonths = status === "repaid" ? term : monthsElapsed;
  const receivedInterest = monthlyInterest * effectiveMonths;
  const expectedTotalInterest = monthlyInterest * term;
  const repaidPrincipal = status === "repaid" ? loan.principal : 0;
  const remainingExposure = loan.principal - repaidPrincipal;

  return {
    monthsElapsed,
    termMonths: term,
    monthlyInterest,
    receivedInterest,
    expectedTotalInterest,
    repaidPrincipal,
    remainingExposure,
    maturityDate: maturityDate(loan),
    progressPct: term > 0 ? Math.min(100, (monthsElapsed / term) * 100) : 0,
    status,
    autoRepaid,
  };
}

export interface FingoodSummary {
  deposits: number;
  withdrawals: number;
  interestReceived: number;
  activeExposure: number; // principal currently out in active loans
  freeCash: number; // idle: returned principal + interest not reinvested
  totalValue: number; // deposits + interest − withdrawals
}

/**
 * Fingood account summary. Total value = deposits + interest received − withdrawals
 * (returned principal cancels out, so reinvesting it is not new capital). Free cash
 * = whatever isn't currently deployed in active loans.
 */
export function fingoodSummary(
  loans: FingoodLoan[],
  cashflows: FingoodCashflow[],
  now: Date = new Date(),
): FingoodSummary {
  const deposits = cashflows
    .filter((c) => c.kind === "deposit")
    .reduce((s, c) => s + Number(c.amount), 0);
  const withdrawals = cashflows
    .filter((c) => c.kind === "withdrawal")
    .reduce((s, c) => s + Number(c.amount), 0);

  let interestReceived = 0;
  let activeExposure = 0;
  for (const loan of loans) {
    const m = loanMetrics(loan, now);
    interestReceived += m.receivedInterest;
    activeExposure += m.remainingExposure;
  }

  const totalValue = deposits + interestReceived - withdrawals;
  return {
    deposits,
    withdrawals,
    interestReceived,
    activeExposure,
    freeCash: totalValue - activeExposure,
    totalValue,
  };
}

/** Portfolio value contribution of Fingood (CZK). */
export function fingoodValueCzk(
  loans: FingoodLoan[],
  cashflows: FingoodCashflow[],
  now: Date = new Date(),
): number {
  return fingoodSummary(loans, cashflows, now).totalValue;
}
