import type { SupabaseClient } from "@supabase/supabase-js";

// CZK conversion using stored ČNB rates. Base currency is CZK (spec §4).
// GBX (pence) is 1/100 GBP — T212 quotes some LSE instruments in pence.

export async function loadFxRates(
  supabase: SupabaseClient,
  onDate?: string,
): Promise<Map<string, number>> {
  // Latest rate at or before the given date for each base currency.
  const query = supabase
    .from("fx_rates")
    .select("base, rate, date")
    .eq("quote", "CZK")
    .order("date", { ascending: false });
  if (onDate) query.lte("date", onDate);

  const { data } = await query;
  const map = new Map<string, number>();
  map.set("CZK", 1);
  for (const row of data ?? []) {
    if (!map.has(row.base)) map.set(row.base, Number(row.rate));
  }
  return map;
}

export function toCzk(amount: number, currency: string, rates: Map<string, number>): number {
  const cur = currency.toUpperCase();
  if (cur === "CZK") return amount;
  if (cur === "GBX" || cur === "GBP PENCE") {
    const gbp = rates.get("GBP");
    return gbp ? (amount / 100) * gbp : amount;
  }
  const rate = rates.get(cur);
  return rate ? amount * rate : amount;
}
