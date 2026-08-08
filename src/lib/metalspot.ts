import "server-only";
import type { MetalType } from "./types";
import { YAHOO_SYMBOL } from "./metals";

// Live precious-metal spot prices in USD per troy ounce, from Yahoo Finance's
// public chart endpoint (no API key). Best-effort per metal — a failure for one
// metal doesn't drop the others.
export async function fetchMetalSpotUsdPerOz(): Promise<Map<MetalType, number>> {
  const metals = Object.keys(YAHOO_SYMBOL) as MetalType[];

  const entries = await Promise.all(
    metals.map(async (metal) => {
      try {
        const res = await fetch(
          `https://query1.finance.yahoo.com/v8/finance/chart/${YAHOO_SYMBOL[metal]}?interval=1d&range=1d`,
          { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store" },
        );
        if (!res.ok) return null;
        const json = await res.json();
        const price = json?.chart?.result?.[0]?.meta?.regularMarketPrice;
        return typeof price === "number" ? ([metal, price] as const) : null;
      } catch {
        return null;
      }
    }),
  );

  const map = new Map<MetalType, number>();
  for (const e of entries) if (e) map.set(e[0], e[1]);
  return map;
}
