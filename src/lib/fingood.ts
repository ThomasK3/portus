import type { FingoodLoan } from "./types";

// Fingood P2B loans (revised model). Everything is derived automatically from the
// loan parameters — principal, interest rate p.a., start date and term in months —
// no manual payment entry. Modeled as a bullet loan: monthly interest accrues and
// the principal returns at maturity (spec §2.3: a loan, not a priced asset).

export interface LoanMetrics {
  monthsElapsed: number; // capped at term
  termMonths: number;
  monthlyInterest: number; // CZK
  receivedInterest: number; // CZK, auto-derived
  expectedTotalInterest: number; // CZK over the full term
  repaidPrincipal: number; // CZK
  remainingExposure: number; // CZK
  maturityDate: Date | null;
  progressPct: number; // 0..100
}

/** Whole months elapsed between two dates (not counting a partial final month). */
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

export function loanMetrics(loan: FingoodLoan, now: Date = new Date()): LoanMetrics {
  const term = loan.term_months ?? 0;
  const invested = new Date(loan.invested_at);
  const elapsedRaw = monthsBetween(invested, now);
  const monthsElapsed = term > 0 ? Math.min(elapsedRaw, term) : elapsedRaw;

  const monthlyInterest = (loan.principal * (loan.interest_rate / 100)) / 12;
  // 'repaid' → whole term received & principal returned; otherwise accrue by elapsed.
  const effectiveMonths = loan.status === "repaid" ? term : monthsElapsed;
  const receivedInterest = monthlyInterest * effectiveMonths;
  const expectedTotalInterest = monthlyInterest * term;
  const repaidPrincipal = loan.status === "repaid" ? loan.principal : 0;
  const remainingExposure = loan.principal - repaidPrincipal;

  return {
    monthsElapsed,
    termMonths: term,
    monthlyInterest,
    receivedInterest,
    expectedTotalInterest,
    repaidPrincipal,
    remainingExposure,
    maturityDate: term > 0 ? addMonths(invested, term) : null,
    progressPct: term > 0 ? Math.min(100, (monthsElapsed / term) * 100) : 0,
  };
}

/** Portfolio value contribution of Fingood = outstanding principal (CZK). */
export function fingoodValueCzk(loans: FingoodLoan[], now: Date = new Date()): number {
  return loans.reduce((sum, loan) => sum + loanMetrics(loan, now).remainingExposure, 0);
}
