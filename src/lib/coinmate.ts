import "server-only";
import { createHmac } from "crypto";

// Coinmate API client (spec §2.2). Private endpoints are POST form-encoded and
// signed: signature = HMAC-SHA256(nonce + clientId + publicKey) keyed with the
// private key, hex uppercase. The nonce MUST be monotonically increasing — the
// caller seeds it from sync_state.last_nonce and persists the last used value,
// otherwise requests start failing (classic Coinmate bug).

const BASE = "https://coinmate.io/api";

export interface CoinmateTrade {
  transactionId: string;
  createdTimestamp: number; // ms
  currencyPair: string; // 'BTC_CZK'
  type: string; // 'BUY' | 'SELL' | 'QUICK_BUY' | 'QUICK_SELL'
  price: number; // quote currency per unit
  amount: number; // base amount
  fee: number;
  feeCurrency?: string;
}

export interface CoinmateBalance {
  [asset: string]: { currency: string; balance: number; reserved: number; available: number };
}

interface CoinmateResponse<T> {
  error: boolean;
  errorMessage: string | null;
  data: T;
}

/** Public ticker — no auth. Used for the current BTC price. */
export async function coinmateTicker(currencyPair = "BTC_CZK"): Promise<{ last: number }> {
  const res = await fetch(`${BASE}/ticker?currencyPair=${currencyPair}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Coinmate ticker ${currencyPair} -> ${res.status}`);
  const json = (await res.json()) as CoinmateResponse<{ last: number }>;
  if (json.error) throw new Error(`Coinmate ticker: ${json.errorMessage}`);
  return json.data;
}

export function createCoinmateClient(startNonce: number) {
  const CLIENT_ID = process.env.COINMATE_CLIENT_ID;
  const PUBLIC = process.env.COINMATE_PUBLIC_KEY;
  const PRIVATE = process.env.COINMATE_PRIVATE_KEY;

  // Seed above both the last persisted nonce and the current clock so we never
  // reuse or go backwards, even across restarts.
  let nonce = Math.max(startNonce + 1, Date.now());

  async function call<T>(endpoint: string, params: Record<string, string> = {}): Promise<T> {
    if (!CLIENT_ID || !PUBLIC || !PRIVATE) {
      throw new Error("COINMATE_CLIENT_ID / COINMATE_PUBLIC_KEY / COINMATE_PRIVATE_KEY not set");
    }
    const n = nonce++;
    const signature = createHmac("sha256", PRIVATE)
      .update(`${n}${CLIENT_ID}${PUBLIC}`)
      .digest("hex")
      .toUpperCase();

    const body = new URLSearchParams({
      clientId: CLIENT_ID,
      publicKey: PUBLIC,
      nonce: String(n),
      signature,
      ...params,
    });

    const res = await fetch(`${BASE}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
    });
    const json = (await res.json()) as CoinmateResponse<T>;
    if (json.error) throw new Error(`Coinmate ${endpoint}: ${json.errorMessage}`);
    return json.data;
  }

  return {
    balances: () => call<CoinmateBalance>("balances"),
    tradeHistory: (params: Record<string, string> = {}) =>
      call<CoinmateTrade[]>("tradeHistory", { limit: "1000", sort: "DESC", ...params }),
    /** Highest nonce used so far — persist this to sync_state.last_nonce. */
    lastNonce: () => nonce - 1,
  };
}
