import type { Trade, T212DividendRow, FingoodLoan, RealEstate } from "./types";
import { buildCashflow } from "./cashflow";

// Czech personal-income tax overview for investors. Orientation only — not tax
// advice. Covers what the data supports:
//   - Securities (T212 stocks/ETFs): FIFO realized gains per sale, with the 3-year
//     time test (holding > 3 years → exempt) and the 100 000 CZK value test (annual
//     gross sale proceeds ≤ 100k → exempt).
//   - Crypto: same two tests, separate 100k pool (both tests apply from 2025).
//   - Dividends: total received in the year (foreign withholding may be creditable).
//   - Fingood interest: received interest in the year (taxable income).
// CZK conversion uses each trade's frozen FX rate (fx_rate_czk); strictly the tax
// office wants ČNB rates, so treat amounts as close estimates.

const VALUE_TEST_LIMIT = 100_000; // CZK, annual gross sale proceeds

export interface RealizedPiece {
  symbol: string;
  assetClass: string;
  buyDate: string;
  sellDate: string;
  qty: number;
  grossSaleCzk: number; // sale value (value-test basis)
  costCzk: number; // acquisition cost incl. fees
  gainCzk: number; // proceeds (net of sell fee) − cost
  heldOver3y: boolean;
  year: number; // sell year
}

export interface AssetTaxSummary {
  grossSaleCzk: number;
  valueTestExempt: boolean; // gross annual sale proceeds ≤ 100k
  exemptTimeGainCzk: number; // gain on pieces held > 3 years
  taxableGainCzk: number; // gain subject to tax after both tests (may be negative = loss)
  totalGainCzk: number;
  sales: RealizedPiece[];
}

export interface TaxReport {
  year: number;
  securities: AssetTaxSummary;
  crypto: AssetTaxSummary;
  dividendsCzk: number;
  fingoodInterestCzk: number;
  hasData: boolean;
}

export interface TaxInputs {
  year: number;
  trades: Trade[];
  dividends: T212DividendRow[];
  loans: FingoodLoan[];
  realEstate: RealEstate[];
  now?: Date;
}

function addYears(iso: string, n: number): Date {
  const d = new Date(iso);
  d.setFullYear(d.getFullYear() + n);
  return d;
}

// FIFO match sells against buy lots, per symbol, recording one piece per matched
// lot with its own acquisition date (so the time test is exact).
export function realizedPieces(trades: Trade[]): RealizedPiece[] {
  const bySymbol = new Map<string, Trade[]>();
  for (const t of trades) {
    const arr = bySymbol.get(t.symbol) ?? [];
    arr.push(t);
    bySymbol.set(t.symbol, arr);
  }

  const pieces: RealizedPiece[] = [];

  for (const [symbol, symbolTrades] of bySymbol) {
    const ordered = [...symbolTrades].sort(
      (a, b) => new Date(a.executed_at).getTime() - new Date(b.executed_at).getTime(),
    );
    const lots: { qty: number; unitCostCzk: number; buyDate: string; assetClass: string }[] = [];

    for (const t of ordered) {
      const fx = t.fx_rate_czk ?? 1;
      if (t.side === "buy") {
        const unitCostCzk = t.quantity > 0 ? (t.price * fx) + (t.fee * fx) / t.quantity : t.price * fx;
        lots.push({ qty: t.quantity, unitCostCzk, buyDate: t.executed_at, assetClass: t.asset_class });
      } else {
        let remaining = t.quantity;
        const sellUnitGrossCzk = t.price * fx;
        const sellFeePerUnit = t.quantity > 0 ? (t.fee * fx) / t.quantity : 0;
        while (remaining > 1e-9 && lots.length > 0) {
          const lot = lots[0];
          const take = Math.min(remaining, lot.qty);
          const grossSaleCzk = take * sellUnitGrossCzk;
          const proceedsCzk = grossSaleCzk - take * sellFeePerUnit;
          const costCzk = take * lot.unitCostCzk;
          pieces.push({
            symbol,
            assetClass: lot.assetClass,
            buyDate: lot.buyDate,
            sellDate: t.executed_at,
            qty: take,
            grossSaleCzk,
            costCzk,
            gainCzk: proceedsCzk - costCzk,
            heldOver3y: new Date(t.executed_at) > addYears(lot.buyDate, 3),
            year: new Date(t.executed_at).getFullYear(),
          });
          lot.qty -= take;
          remaining -= take;
          if (lot.qty <= 1e-9) lots.shift();
        }
      }
    }
  }

  return pieces;
}

function summarize(pieces: RealizedPiece[]): AssetTaxSummary {
  const grossSaleCzk = pieces.reduce((s, p) => s + p.grossSaleCzk, 0);
  const valueTestExempt = grossSaleCzk <= VALUE_TEST_LIMIT;
  const exemptTimeGainCzk = pieces.filter((p) => p.heldOver3y).reduce((s, p) => s + p.gainCzk, 0);
  const totalGainCzk = pieces.reduce((s, p) => s + p.gainCzk, 0);
  // After the value test: if the whole year's proceeds are under the limit, nothing
  // is taxable. Otherwise only pieces held ≤ 3 years remain taxable.
  const taxableGainCzk = valueTestExempt
    ? 0
    : pieces.filter((p) => !p.heldOver3y).reduce((s, p) => s + p.gainCzk, 0);
  return {
    grossSaleCzk,
    valueTestExempt,
    exemptTimeGainCzk,
    taxableGainCzk,
    totalGainCzk,
    sales: pieces.sort((a, b) => (a.sellDate < b.sellDate ? 1 : -1)),
  };
}

export function buildTaxReport(input: TaxInputs): TaxReport {
  const now = input.now ?? new Date();
  const year = input.year;

  const allPieces = realizedPieces(input.trades).filter((p) => p.year === year);
  const securities = summarize(allPieces.filter((p) => p.assetClass !== "crypto"));
  const crypto = summarize(allPieces.filter((p) => p.assetClass === "crypto"));

  const dividendsCzk = input.dividends
    .filter((d) => d.paid_on.slice(0, 4) === String(year))
    .reduce((s, d) => s + Number(d.amount || 0), 0);

  // Fingood interest received in the year (realized months only).
  const monthsBack = (now.getFullYear() - year + 1) * 12;
  const cf = buildCashflow({
    dividends: [],
    loans: input.loans,
    realEstate: input.realEstate,
    now,
    historyMonths: Math.max(12, monthsBack),
    projectionMonths: 0,
  });
  const fingoodInterestCzk = cf.months
    .filter((m) => m.month.slice(0, 4) === String(year) && !m.future)
    .reduce((s, m) => s + m.fingood, 0);

  const hasData =
    allPieces.length > 0 || dividendsCzk > 0 || fingoodInterestCzk > 0;

  return { year, securities, crypto, dividendsCzk, fingoodInterestCzk, hasData };
}

/** Years with any taxable activity (sales, dividends, or fingood interest). */
export function availableTaxYears(input: Omit<TaxInputs, "year">): number[] {
  const now = input.now ?? new Date();
  const years = new Set<number>();
  for (const p of realizedPieces(input.trades)) years.add(p.year);
  for (const d of input.dividends) years.add(Number(d.paid_on.slice(0, 4)));
  for (const l of input.loans) {
    const start = new Date(l.invested_at).getFullYear();
    for (let y = start; y <= now.getFullYear(); y++) years.add(y);
  }
  if (years.size === 0) years.add(now.getFullYear());
  return [...years].filter((y) => y <= now.getFullYear()).sort((a, b) => b - a);
}
