import type { HistoryPoint } from "./history";
import type { PositionRow } from "@/components/PositionsTable";
import type { ChartAnnotation } from "./types";

// Fully fabricated data for the public /demo page. Nothing here touches the DB or
// the real portfolio — it's a showcase of how a filled-in dashboard looks.

function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CURRENT = { t212: 421_800, crypto: 84_500, metals: 61_200, fingood: 118_000 };

function ramp(from: number, to: number, p: number, noise: number, rnd: () => number): number {
  const base = from + (to - from) * p;
  return Math.max(0, Math.round(base * (1 + (rnd() - 0.5) * noise)));
}

export function buildDemoHistory(): HistoryPoint[] {
  const rnd = mulberry(42);
  const weeks = 78; // ~18 months
  const today = new Date();
  const out: HistoryPoint[] = [];
  for (let i = 0; i <= weeks; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - (weeks - i) * 7);
    const p = i / weeks;
    // each asset appears at a different point in time (undefined before → line starts there)
    out.push({
      date: d.toISOString().slice(0, 10),
      t212: ramp(60_000, CURRENT.t212, p, 0.05, rnd),
      crypto: p < 0.35 ? undefined : ramp(30_000, CURRENT.crypto, (p - 0.35) / 0.65, 0.18, rnd),
      metals: p < 0.5 ? undefined : ramp(70_000, CURRENT.metals, (p - 0.5) / 0.5, 0.04, rnd),
      fingood: p < 0.7 ? undefined : ramp(20_000, CURRENT.fingood, (p - 0.7) / 0.3, 0.02, rnd),
    });
  }
  // pin the last point to the round "current" values
  const last = out[out.length - 1];
  last.t212 = CURRENT.t212;
  last.crypto = CURRENT.crypto;
  last.metals = CURRENT.metals;
  last.fingood = CURRENT.fingood;
  return out;
}

export const demoTotals = {
  t212ValueCzk: CURRENT.t212,
  cryptoValueCzk: CURRENT.crypto,
  metalsValueCzk: CURRENT.metals,
  fingoodValueCzk: CURRENT.fingood,
  realEstateValueCzk: 0,
  t212Ppl: 64_300,
  total: CURRENT.t212 + CURRENT.crypto + CURRENT.metals + CURRENT.fingood,
};

function pos(
  symbol: string,
  assetClass: string,
  qty: number,
  avg: number,
  cur: number,
  buys: { d: string; q: number; p: number }[],
): PositionRow {
  const mv = qty * cur;
  return {
    symbol,
    assetClass,
    currency: "USD",
    openQuantity: qty,
    avgCost: avg,
    currentPrice: cur,
    marketValueCzk: Math.round(mv * 21),
    unrealizedPctLocal: ((cur - avg) / avg) * 100,
    unrealizedCzk: Math.round((cur - avg) * qty * 21),
    logo: `https://images.financialmodelingprep.com/symbol/${symbol}.png`,
    episodes: [
      {
        start: buys[0].d,
        end: null,
        open: true,
        boughtQty: buys.reduce((s, b) => s + b.q, 0),
        soldQty: 0,
        movements: buys.map((b) => ({ side: "buy" as const, quantity: b.q, price: b.p, executedAt: b.d })),
      },
    ],
  };
}

export const demoPositions: PositionRow[] = [
  pos("NVDA", "equity", 14, 92, 187, [{ d: "2024-03-11", q: 8, p: 78 }, { d: "2024-09-02", q: 6, p: 110 }]),
  pos("MSFT", "equity", 9, 340, 502, [{ d: "2024-01-15", q: 9, p: 340 }]),
  pos("AAPL", "equity", 22, 165, 231, [{ d: "2023-11-20", q: 22, p: 165 }]),
  pos("AMZN", "equity", 18, 148, 205, [{ d: "2024-05-06", q: 18, p: 148 }]),
  pos("GOOGL", "equity", 15, 138, 176, [{ d: "2024-02-19", q: 15, p: 138 }]),
  pos("VWCE", "etf", 40, 108, 128, [{ d: "2024-04-01", q: 40, p: 108 }]),
];

export const demoTopCompanies = [
  { symbol: "AAPL", name: "Apple Inc.", price: 231.2, changePct: 0.8, marketCap: 3.5e12 },
  { symbol: "MSFT", name: "Microsoft", price: 502.1, changePct: -0.3, marketCap: 3.7e12 },
  { symbol: "NVDA", name: "NVIDIA", price: 187.4, changePct: 2.1, marketCap: 4.6e12 },
  { symbol: "AMZN", name: "Amazon", price: 205.6, changePct: 0.5, marketCap: 2.1e12 },
  { symbol: "GOOGL", name: "Alphabet", price: 176.3, changePct: 1.2, marketCap: 2.2e12 },
];

export const demoT212Account = {
  total: CURRENT.t212,
  invested: 357_500,
  ppl: demoTotals.t212Ppl,
  result: 128_400,
  free: 3_240,
  blocked: 5_600,
  dividends: 9_180,
  positions: demoPositions.length,
};

export const demoCrypto = {
  valueCzk: CURRENT.crypto,
  qtyBtc: 0.062,
  avgCzk: 1_180_000,
  currentCzk: 1_362_900,
  trades: [
    { date: "2024-06-14", side: "Nákup", qty: 0.03, price: 1_050_000, source: "coinmate" },
    { date: "2024-11-02", side: "Nákup", qty: 0.02, price: 1_240_000, source: "coinmate" },
    { date: "2025-02-20", side: "Nákup", qty: 0.012, price: 1_320_000, source: "manual" },
  ],
};

export const demoFingood = {
  summary: {
    totalValue: CURRENT.fingood,
    activeExposure: 95_000,
    freeCash: 23_000,
    deposits: 110_000,
    interestReceived: 8_000,
    withdrawals: 0,
  },
  loans: [
    { name: "Rezidence Zličín", id: "FG-2024-018", rate: 9.5, term: 18, principal: 50_000, status: "Aktivní", monthly: 396, received: 3_560, remaining: 50_000, maturity: "2026-03-01", progress: 61 },
    { name: "Logistický park Brno", id: "FG-2024-031", rate: 11.0, term: 12, principal: 45_000, status: "Aktivní", monthly: 412, received: 2_890, remaining: 45_000, maturity: "2025-12-15", progress: 58 },
    { name: "Penzion Krkonoše", id: "FG-2023-camp", rate: 8.0, term: 24, principal: 30_000, status: "Splaceno", monthly: 200, received: 4_800, remaining: 0, maturity: "2025-06-01", progress: 100 },
  ],
};

export const demoMetals = {
  totalMarket: CURRENT.metals,
  totalCost: 67_400,
  totalGainPct: -9.2,
  holdings: [
    { metal: "gold", label: "Zlato", desc: "1oz Krugerrand", weightG: 31.1, costCzk: 82_000 * 0.5, marketCzk: 2976 * 31.1, gainPct: -3.4, purchasedAt: "2024-09-12" },
    { metal: "silver", label: "Stříbro", desc: "10oz slitek", weightG: 311, costCzk: 9_400, marketCzk: 43 * 311, gainPct: -12.0, purchasedAt: "2024-11-05" },
    { metal: "gold", label: "Zlato", desc: "Vídeňští filharmonici 1/2oz", weightG: 15.55, costCzk: 41_000, marketCzk: 2976 * 15.55, gainPct: 2.1, purchasedAt: "2025-01-20" },
  ],
};

export const demoMarket = [
  { symbol: "AAPL", name: "Apple Inc.", sector: "Technology", price: 231.2, changePct: 0.8, marketCap: 3.5e12 },
  { symbol: "MSFT", name: "Microsoft Corp.", sector: "Technology", price: 502.1, changePct: -0.3, marketCap: 3.7e12 },
  { symbol: "NVDA", name: "NVIDIA Corp.", sector: "Technology", price: 187.4, changePct: 2.1, marketCap: 4.6e12 },
  { symbol: "JPM", name: "JPMorgan Chase", sector: "Financial Services", price: 268.9, changePct: 0.4, marketCap: 7.6e11 },
  { symbol: "LLY", name: "Eli Lilly", sector: "Health Care", price: 812.5, changePct: 1.5, marketCap: 7.3e11 },
  { symbol: "XOM", name: "Exxon Mobil", sector: "Energy", price: 118.7, changePct: -0.6, marketCap: 5.1e11 },
  { symbol: "COST", name: "Costco", sector: "Consumer Defensive", price: 942.3, changePct: 0.2, marketCap: 4.2e11 },
];

export const demoAnnotations: ChartAnnotation[] = [
  {
    id: "d1",
    start_date: new Date(Date.now() - 220 * 864e5).toISOString().slice(0, 10),
    end_date: null,
    note: "Koupil jsem kovy",
    created_at: "",
  },
  {
    id: "d2",
    start_date: new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10),
    end_date: new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10),
    note: "Propad trhu",
    created_at: "",
  },
];
