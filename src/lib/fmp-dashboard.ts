import "server-only";
import { fmp_, MEGACAP_UNIVERSE, TTL, type FmpQuote } from "./fmp";

/**
 * Top N US large caps by market cap. The S&P 500 constituent list and batch quote
 * are paid-tier only, so we quote a curated megacap universe individually (cached
 * ~1h to conserve the free-tier daily budget) and rank by market cap.
 */
export async function getTopMegacaps(limit = 15): Promise<FmpQuote[]> {
  const results = await Promise.all(
    MEGACAP_UNIVERSE.map(async (symbol) => {
      try {
        const q = await fmp_.quote(symbol, TTL.dashboard);
        return q[0] ?? null;
      } catch {
        return null;
      }
    }),
  );

  return results
    .filter((q): q is FmpQuote => q != null && typeof q.marketCap === "number")
    .sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0))
    .slice(0, limit);
}
