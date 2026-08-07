// Money-weighted return (XIRR). Solves for the rate r where the NPV of dated cash
// flows is zero. Sign convention: money leaving your pocket (buys, invested
// principal) is negative; money coming back (sells, repayments, current value) is
// positive. Add the current position value as a final positive flow to annualise an
// open position.

export interface CashFlow {
  date: Date;
  amount: number;
}

const DAYS_PER_YEAR = 365;

function npv(rate: number, flows: CashFlow[], t0: number): number {
  return flows.reduce((acc, f) => {
    const years = (f.date.getTime() - t0) / (DAYS_PER_YEAR * 86_400_000);
    return acc + f.amount / Math.pow(1 + rate, years);
  }, 0);
}

/**
 * Returns the annualised money-weighted rate as a decimal (0.12 = 12%), or null
 * when it can't be solved (e.g. all flows same sign, or no convergence).
 */
export function xirr(flows: CashFlow[]): number | null {
  if (flows.length < 2) return null;
  const hasPos = flows.some((f) => f.amount > 0);
  const hasNeg = flows.some((f) => f.amount < 0);
  if (!hasPos || !hasNeg) return null;

  const t0 = Math.min(...flows.map((f) => f.date.getTime()));

  // Newton–Raphson with a numeric derivative.
  let rate = 0.1;
  for (let i = 0; i < 100; i++) {
    const f0 = npv(rate, flows, t0);
    const f1 = npv(rate + 1e-6, flows, t0);
    const deriv = (f1 - f0) / 1e-6;
    if (Math.abs(deriv) < 1e-12) break;
    const next = rate - f0 / deriv;
    if (!Number.isFinite(next)) break;
    if (Math.abs(next - rate) < 1e-8) return next <= -1 ? null : next;
    rate = next;
  }

  // Bisection fallback over a wide bracket.
  let lo = -0.9999;
  let hi = 100;
  let flo = npv(lo, flows, t0);
  const fhi = npv(hi, flows, t0);
  if (flo * fhi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fmid = npv(mid, flows, t0);
    if (Math.abs(fmid) < 1e-7) return mid;
    if (flo * fmid < 0) hi = mid;
    else {
      lo = mid;
      flo = fmid;
    }
  }
  return (lo + hi) / 2;
}
