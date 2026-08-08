import "server-only";

// Financial Modeling Prep — "stable" API (the legacy /api/v3 endpoints were retired
// on 2025-08-31). Query-param style: /stable/<endpoint>?symbol=...&apikey=...
//
// Availability depends on the plan. On the free/basic tier these WORK: quote,
// profile, search-symbol, income/balance/cash-flow statements, ratios-ttm. These
// are RESTRICTED (paid): sp500-constituent, company-screener, batch-quote,
// news/stock — so we avoid them and use a curated megacap list instead.
//
// Cache aggressively (spec §2.4). Data is display-licensed for a private,
// logged-in dashboard only; do not expose publicly.

const BASE = "https://financialmodelingprep.com/stable";
const KEY = process.env.FMP_API_KEY;

export const TTL = {
  quote: 300,
  dashboard: 3_600, // dashboard megacap quotes — conserve the daily call budget
  profile: 86_400,
  statement: 86_400,
  search: 3_600,
} as const;

async function fmp<T>(
  endpoint: string,
  params: Record<string, string> = {},
  revalidate: number = TTL.quote,
): Promise<T> {
  if (!KEY) throw new Error("FMP_API_KEY is not set");
  const q = new URLSearchParams({ ...params, apikey: KEY });
  const res = await fetch(`${BASE}/${endpoint}?${q}`, { next: { revalidate } });
  const text = await res.text();
  if (!res.ok || text.startsWith("Restricted") || text.startsWith("Legacy")) {
    throw new Error(`FMP ${endpoint}: ${res.status} ${text.slice(0, 120)}`);
  }
  return JSON.parse(text) as T;
}

export function isFmpConfigured(): boolean {
  return Boolean(KEY);
}

export interface FmpQuote {
  symbol: string;
  name: string;
  price: number;
  changePercentage: number;
  change: number;
  marketCap: number;
  exchange: string;
  volume: number;
}

export interface FmpProfile {
  symbol: string;
  companyName: string;
  currency: string;
  exchange: string;
  industry: string;
  sector: string;
  country: string;
  description: string;
  image: string;
  isEtf: boolean;
  price: number;
  marketCap: number;
}

export interface FmpSearchResult {
  symbol: string;
  name: string;
  currency: string;
  exchange: string;
  exchangeFullName: string;
}

// Public logo CDN — no API call needed (spec §7 asset icon).
export function fmpLogo(symbol: string): string {
  return `https://images.financialmodelingprep.com/symbol/${symbol.toUpperCase()}.png`;
}

export const fmp_ = {
  quote: (symbol: string, revalidate: number = TTL.quote) =>
    fmp<FmpQuote[]>("quote", { symbol }, revalidate),
  profile: (symbol: string) => fmp<FmpProfile[]>("profile", { symbol }, TTL.profile),
  search: (query: string, limit = 20) =>
    fmp<FmpSearchResult[]>("search-symbol", { query, limit: String(limit) }, TTL.search),
  incomeStatement: (symbol: string, limit = 5) =>
    fmp<Record<string, unknown>[]>("income-statement", { symbol, limit: String(limit) }, TTL.statement),
  balanceSheet: (symbol: string, limit = 5) =>
    fmp<Record<string, unknown>[]>("balance-sheet-statement", { symbol, limit: String(limit) }, TTL.statement),
  cashFlow: (symbol: string, limit = 5) =>
    fmp<Record<string, unknown>[]>("cash-flow-statement", { symbol, limit: String(limit) }, TTL.statement),
  ratiosTtm: (symbol: string) =>
    fmp<Record<string, unknown>[]>("ratios-ttm", { symbol }, TTL.statement),
};

// Curated large-cap US universe used where the (paid) S&P 500 list / screener
// aren't available. Quoted individually and ranked by market cap.
export const MEGACAP_UNIVERSE = [
  "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "AVGO", "TSLA",
  "LLY", "JPM", "V", "XOM", "UNH", "MA", "COST", "JNJ", "WMT",
  "PG", "HD", "ORCL", "NFLX", "AMD",
];
