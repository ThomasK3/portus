import "server-only";

// Yahoo Finance daily history (no API key). Used to backfill historical portfolio
// value. Returns raw daily closes + split events so holdings can be reconstructed
// correctly across stock splits.

export interface YahooDaily {
  closes: Map<string, number>; // dateISO -> close (in the day's share terms)
  splits: Map<string, number>; // dateISO -> split factor (e.g. 10 for a 10:1)
}

export async function fetchYahooDaily(symbol: string, fromMs: number): Promise<YahooDaily | null> {
  const p1 = Math.floor(fromMs / 1000);
  const p2 = Math.floor(Date.now() / 1000);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol,
  )}?period1=${p1}&period2=${p2}&interval=1d&events=split`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store" });
    if (!res.ok) return null;
    const json = await res.json();
    const r = json?.chart?.result?.[0];
    if (!r?.timestamp) return null;

    const ts: number[] = r.timestamp;
    const close: (number | null)[] = r.indicators?.quote?.[0]?.close ?? [];
    const closes = new Map<string, number>();
    for (let i = 0; i < ts.length; i++) {
      const c = close[i];
      if (c != null) closes.set(new Date(ts[i] * 1000).toISOString().slice(0, 10), c);
    }

    const splits = new Map<string, number>();
    const sp = r.events?.splits ?? {};
    for (const k of Object.keys(sp)) {
      const s = sp[k];
      const factor = s.denominator ? s.numerator / s.denominator : 1;
      if (factor > 0) splits.set(new Date(s.date * 1000).toISOString().slice(0, 10), factor);
    }
    return { closes, splits };
  } catch {
    return null;
  }
}

/** Daily FX rate map (dateISO -> rate) for e.g. "USDCZK=X". */
export async function fetchYahooFx(pair: string, fromMs: number): Promise<Map<string, number>> {
  const d = await fetchYahooDaily(pair, fromMs);
  return d?.closes ?? new Map();
}

// Nearest available value on or before a date (forward-fill gaps/weekends).
export function asOf(map: Map<string, number>, date: string): number | undefined {
  if (map.has(date)) return map.get(date);
  let best: string | undefined;
  for (const k of map.keys()) if (k <= date && (best === undefined || k > best)) best = k;
  return best ? map.get(best) : undefined;
}
