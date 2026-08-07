import type { FingoodLoan, FingoodPayment } from "./types";
import { xirr, type CashFlow } from "./xirr";

// Fingood P2B loans are modeled as loans, NOT as assets with a market price
// (spec §2.3). There is no "current price", so there is no unrealized %. The
// return metric is XIRR over the actual cash flows.

export interface LoanMetrics {
  loanId: string;
  repaidPrincipal: number;
  receivedInterest: number;
  remainingExposure: number; // principal still outstanding (CZK)
  xirr: number | null; // annualised money-weighted return, decimal
}

export function loanMetrics(loan: FingoodLoan, payments: FingoodPayment[]): LoanMetrics {
  const repaidPrincipal = payments.reduce((s, p) => s + p.principal_amount, 0);
  const receivedInterest = payments.reduce((s, p) => s + p.interest_amount, 0);
  const remainingExposure = Math.max(0, loan.principal - repaidPrincipal);

  // Cash flows: principal out at investment (negative), each payment in (positive).
  const flows: CashFlow[] = [
    { date: new Date(loan.invested_at), amount: -loan.principal },
    ...payments.map((p) => ({
      date: new Date(p.paid_at),
      amount: p.principal_amount + p.interest_amount,
    })),
  ];
  // For an active loan, treat the still-outstanding principal as a final inflow
  // today so the rate reflects money still at work rather than a loss.
  if (loan.status === "active" && remainingExposure > 0) {
    flows.push({ date: new Date(), amount: remainingExposure });
  }

  return {
    loanId: loan.id,
    repaidPrincipal,
    receivedInterest,
    remainingExposure,
    xirr: xirr(flows),
  };
}

/** Portfolio value contribution of Fingood = outstanding principal (CZK). */
export function fingoodValueCzk(loans: FingoodLoan[], payments: FingoodPayment[]): number {
  return loans.reduce((sum, loan) => {
    const paid = payments
      .filter((p) => p.loan_id === loan.id)
      .reduce((s, p) => s + p.principal_amount, 0);
    return sum + Math.max(0, loan.principal - paid);
  }, 0);
}
