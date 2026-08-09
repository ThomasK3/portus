import "server-only";

// Trading 212 public API client (read-only).
//
// AUTH: HTTP Basic with the API key id + secret — `Authorization: Basic
// base64(KEY_ID:SECRET)` (spec §2.1, confirmed empirically: this returns 200 while
// the key id alone returns 401). Generate the key with read-only scopes only (no
// order permissions).

export interface T212Creds {
  apiKey: string;
  apiSecret: string;
  base?: string;
}

export interface T212Cash {
  free: number;
  total: number;
  invested: number;
  ppl: number; // unrealised P/L
  result: number;
  pieCash: number;
  blocked: number | null;
}

export interface T212Position {
  ticker: string; // T212 ticker, e.g. "AAPL_US_EQ"
  quantity: number;
  averagePrice: number;
  currentPrice: number;
  ppl: number;
  fxPpl: number | null;
  initialFillDate: string;
  maxBuy: number;
  maxSell: number;
  pieQuantity: number;
}

// Real /equity/history/orders shape: one item per fill, nested { order, fill }.
export interface T212HistoryItem {
  order: {
    id: number;
    type: string;
    ticker: string;
    status: string; // 'FILLED' | ...
    side?: "BUY" | "SELL";
    currency?: string;
    quantity?: number | null;
    filledQuantity?: number | null;
    createdAt: string;
    instrument?: { ticker: string; name: string; isin: string; currency: string };
  };
  fill?: {
    id: number;
    quantity: number; // signed: negative = sell
    price: number;
    type: string;
    filledAt: string;
    walletImpact?: {
      currency: string;
      netValue: number;
      fxRate: number;
      taxes: { name: string; quantity: number }[];
    };
  } | null;
}

export interface T212Instrument {
  ticker: string;
  type: string; // 'STOCK' | 'ETF' | ...
  shortName: string;
  name: string;
  currencyCode: string;
  isin: string;
  addedOn: string;
  maxOpenQuantity: number;
  minTradeQuantity: number;
}

export class T212Error extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: string,
  ) {
    super(message);
    this.name = "T212Error";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface T212AccountInfo {
  id: number;
  currencyCode: string;
}

export interface T212Dividend {
  ticker: string;
  amount: number; // in account currency
  currency: string;
  grossAmountPerShare: number;
  quantity: number;
  paidOn?: string;
}

// Build a client bound to one user's credentials (from the connections table).
export function createT212(creds: T212Creds) {
  const base = creds.base ?? "https://live.trading212.com/api/v0";
  const auth = "Basic " + Buffer.from(`${creds.apiKey}:${creds.apiSecret}`).toString("base64");

  // Fetch with exponential backoff on 429/5xx (T212 rate limits are strict).
  async function t212Fetch<T>(path: string, attempt = 0): Promise<T> {
    const res = await fetch(`${base}${path}`, {
      headers: { Authorization: auth },
      cache: "no-store",
    });
    if (res.status === 429 || res.status >= 500) {
      if (attempt >= 5) {
        throw new T212Error(`T212 ${path} failed after retries`, res.status, await res.text());
      }
      const retryAfter = Number(res.headers.get("retry-after"));
      const backoff =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : Math.min(1000 * 2 ** attempt, 30_000);
      await sleep(backoff + Math.random() * 250);
      return t212Fetch<T>(path, attempt + 1);
    }
    if (!res.ok) {
      throw new T212Error(`T212 ${path} -> ${res.status}`, res.status, await res.text());
    }
    return (await res.json()) as T;
  }

  return {
    cash: () => t212Fetch<T212Cash>("/equity/account/cash"),
    accountInfo: () => t212Fetch<T212AccountInfo>("/equity/account/info"),
    portfolio: () => t212Fetch<T212Position[]>("/equity/portfolio"),
    instruments: () => t212Fetch<T212Instrument[]>("/equity/metadata/instruments"),
    dividends: (params?: { cursor?: number; limit?: number }) => {
      const q = new URLSearchParams();
      if (params?.cursor) q.set("cursor", String(params.cursor));
      q.set("limit", String(params?.limit ?? 50));
      return t212Fetch<{ items: T212Dividend[]; nextPagePath: string | null }>(
        `/history/dividends?${q.toString()}`,
      );
    },
    orders: (params?: { cursor?: number; limit?: number; ticker?: string }) => {
      const q = new URLSearchParams();
      if (params?.cursor) q.set("cursor", String(params.cursor));
      if (params?.limit) q.set("limit", String(params.limit));
      if (params?.ticker) q.set("ticker", params.ticker);
      const qs = q.toString();
      return t212Fetch<{ items: T212HistoryItem[]; nextPagePath: string | null }>(
        `/equity/history/orders${qs ? `?${qs}` : ""}`,
      );
    },
  };
}

export type T212Client = ReturnType<typeof createT212>;

/**
 * T212 tickers look like "AAPL_US_EQ" / "VWCE_EQ". Reduce to a clean symbol for
 * display and for matching against FMP / quote_cache.
 */
// T212 keeps some legacy tickers (e.g. Meta is still "FB"). Normalise to the
// current symbol so display, logos and FMP lookups line up.
const SYMBOL_ALIAS: Record<string, string> = { FB: "META" };

export function cleanTicker(ticker: string): string {
  const base = ticker.split("_")[0];
  return SYMBOL_ALIAS[base] ?? base;
}

export function t212TypeToAssetClass(type: string): "equity" | "etf" | "crypto" {
  const t = type.toUpperCase();
  if (t === "ETF") return "etf";
  return "equity";
}
