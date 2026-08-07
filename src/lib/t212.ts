import "server-only";

// Trading 212 public API client (read-only).
//
// NOTE ON AUTH: the spec (§2.1) describes `Authorization: Basic base64(KEY:SECRET)`,
// but the live Trading 212 public API uses a single API key passed directly in the
// `Authorization` header (no secret, no Basic scheme). This client implements the
// real behaviour. Generate the key with read-only scopes only (no order permissions).

const BASE = process.env.T212_API_BASE ?? "https://live.trading212.com/api/v0";
const KEY = process.env.T212_API_KEY;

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

export interface T212Order {
  type: string;
  id: number;
  ticker: string;
  fillPrice: number | null;
  fillCost: number | null;
  filledQuantity: number | null;
  filledValue: number | null;
  status: string;
  dateModified: string;
  dateCreated: string;
  dateExecuted: string | null;
  fillType: string | null;
  orderedQuantity: number | null;
  orderedValue: number | null;
  limitPrice: number | null;
  stopPrice: number | null;
  taxes: { fillId: string; name: string; quantity: number; timeCharged: string }[];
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

/**
 * Fetch with exponential backoff on 429/5xx. Honours `Retry-After` when present.
 * T212 rate limits are strict — this is the reason all reads go through a cron
 * into the DB rather than being called on-demand from the UI.
 */
async function t212Fetch<T>(path: string, attempt = 0): Promise<T> {
  if (!KEY) throw new T212Error("T212_API_KEY is not set", 0);

  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: KEY },
    cache: "no-store",
  });

  if (res.status === 429 || res.status >= 500) {
    if (attempt >= 5) {
      throw new T212Error(`T212 ${path} failed after retries`, res.status, await res.text());
    }
    const retryAfter = Number(res.headers.get("retry-after"));
    const backoff = Number.isFinite(retryAfter) && retryAfter > 0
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

export const t212 = {
  cash: () => t212Fetch<T212Cash>("/equity/account/cash"),
  portfolio: () => t212Fetch<T212Position[]>("/equity/portfolio"),
  instruments: () => t212Fetch<T212Instrument[]>("/equity/metadata/instruments"),
  orders: (params?: { cursor?: number; limit?: number; ticker?: string }) => {
    const q = new URLSearchParams();
    if (params?.cursor) q.set("cursor", String(params.cursor));
    if (params?.limit) q.set("limit", String(params.limit));
    if (params?.ticker) q.set("ticker", params.ticker);
    const qs = q.toString();
    return t212Fetch<{ items: T212Order[]; nextPagePath: string | null }>(
      `/equity/history/orders${qs ? `?${qs}` : ""}`,
    );
  },
};

/**
 * T212 tickers look like "AAPL_US_EQ" / "VWCE_EQ". Reduce to a clean symbol for
 * display and for matching against FMP / quote_cache.
 */
export function cleanTicker(ticker: string): string {
  return ticker.split("_")[0];
}

export function t212TypeToAssetClass(type: string): "equity" | "etf" | "crypto" {
  const t = type.toUpperCase();
  if (t === "ETF") return "etf";
  return "equity";
}
