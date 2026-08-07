import "server-only";

// Financial Modeling Prep client (spec §2.4). Free tier: 250 req/day, EOD US data.
// Cache aggressively — the caller is responsible for TTLs (quotes 1–5 min,
// profiles/statements 24h, S&P 500 list weekly). Data is display-licensed for a
// private, logged-in dashboard only; do not expose publicly.

const BASE = "https://financialmodelingprep.com/api/v3";
const KEY = process.env.FMP_API_KEY;

async function fmp<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  if (!KEY) throw new Error("FMP_API_KEY is not set");
  const q = new URLSearchParams({ ...params, apikey: KEY });
  const res = await fetch(`${BASE}${path}?${q}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`FMP ${path} -> ${res.status}: ${await res.text()}`);
  return (await res.json()) as T;
}

export interface FmpQuote {
  symbol: string;
  name: string;
  price: number;
  changesPercentage: number;
  change: number;
  marketCap: number;
  exchange: string;
  volume: number;
}

export interface FmpProfile {
  symbol: string;
  companyName: string;
  currency: string;
  exchangeShortName: string;
  industry: string;
  sector: string;
  country: string;
  description: string;
  image: string; // company logo (spec §7 asset icon)
  isEtf: boolean;
  price: number;
  mktCap: number;
}

export interface FmpSp500Constituent {
  symbol: string;
  name: string;
  sector: string;
  subSector: string;
}

export interface FmpSearchResult {
  symbol: string;
  name: string;
  currency: string;
  stockExchange: string;
  exchangeShortName: string;
}

export const fmp_ = {
  quote: (symbols: string | string[]) =>
    fmp<FmpQuote[]>(`/quote/${Array.isArray(symbols) ? symbols.join(",") : symbols}`),
  profile: (symbol: string) => fmp<FmpProfile[]>(`/profile/${symbol}`),
  sp500: () => fmp<FmpSp500Constituent[]>("/sp500_constituent"),
  search: (query: string, limit = 20) =>
    fmp<FmpSearchResult[]>("/search", { query, limit: String(limit) }),
  incomeStatement: (symbol: string, limit = 5) =>
    fmp<Record<string, unknown>[]>(`/income-statement/${symbol}`, { limit: String(limit) }),
  balanceSheet: (symbol: string, limit = 5) =>
    fmp<Record<string, unknown>[]>(`/balance-sheet-statement/${symbol}`, { limit: String(limit) }),
  cashFlow: (symbol: string, limit = 5) =>
    fmp<Record<string, unknown>[]>(`/cash-flow-statement/${symbol}`, { limit: String(limit) }),
  keyMetrics: (symbol: string, limit = 1) =>
    fmp<Record<string, unknown>[]>(`/key-metrics/${symbol}`, { limit: String(limit) }),
  ratios: (symbol: string, limit = 1) =>
    fmp<Record<string, unknown>[]>(`/ratios/${symbol}`, { limit: String(limit) }),
  news: (symbol: string, limit = 20) =>
    fmp<Record<string, unknown>[]>("/stock_news", { tickers: symbol, limit: String(limit) }),
  etfHolder: (symbol: string) => fmp<Record<string, unknown>[]>(`/etf-holder/${symbol}`),
  etfInfo: (symbol: string) => fmp<Record<string, unknown>[]>(`/etf-info/${symbol}`),
};
