// XIRR — money-weighted annualized return over irregularly spaced cashflows.
//
// Sign convention: amount < 0 is money leaving your pocket (capital deployed),
// amount > 0 is money coming back (withdrawals, and the terminal current value).
// Returns a decimal rate (0.12 = +12 % p.a.) or null when it can't be solved:
// fewer than two flows, all flows the same sign (no return can be inferred), or
// the solver fails to converge.

export interface CashFlow {
  date: string | Date; // ISO date (YYYY-MM-DD or full timestamp) or a Date
  amount: number;
}

const YEAR_MS = 365.2425 * 24 * 60 * 60 * 1000;

function npv(rate: number, flows: { t: number; amount: number }[]): number {
  let sum = 0;
  for (const f of flows) sum += f.amount / Math.pow(1 + rate, f.t);
  return sum;
}

function dNpv(rate: number, flows: { t: number; amount: number }[]): number {
  let sum = 0;
  for (const f of flows) sum += (-f.t * f.amount) / Math.pow(1 + rate, f.t + 1);
  return sum;
}

export function xirr(cashflows: CashFlow[]): number | null {
  if (cashflows.length < 2) return null;

  const t0 = Math.min(...cashflows.map((c) => new Date(c.date).getTime()));
  const flows = cashflows.map((c) => ({
    t: (new Date(c.date).getTime() - t0) / YEAR_MS,
    amount: c.amount,
  }));

  const hasPos = flows.some((f) => f.amount > 0);
  const hasNeg = flows.some((f) => f.amount < 0);
  if (!hasPos || !hasNeg) return null;

  // Newton–Raphson from a 10 % guess.
  let rate = 0.1;
  for (let i = 0; i < 100; i++) {
    const value = npv(rate, flows);
    if (Math.abs(value) < 1e-7) return rate;
    const deriv = dNpv(rate, flows);
    if (deriv === 0) break;
    const next = rate - value / deriv;
    if (!Number.isFinite(next) || next <= -0.9999) break; // diverged / left the domain
    if (Math.abs(next - rate) < 1e-9) return next;
    rate = next;
  }

  // Bisection fallback on a wide bracket (−99.99 % … +100 000 % p.a.).
  let lo = -0.9999;
  let hi = 1000;
  let fLo = npv(lo, flows);
  let fHi = npv(hi, flows);
  if (fLo * fHi > 0) return null; // no sign change → no root in range
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid, flows);
    if (Math.abs(fMid) < 1e-7) return mid;
    if (fLo * fMid < 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}
