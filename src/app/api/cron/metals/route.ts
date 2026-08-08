import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchMetalSpotUsdPerOz } from "@/lib/metalspot";
import { loadFxRates } from "@/lib/fx";
import { SPOT_SYMBOL, OZT_IN_GRAMS } from "@/lib/metals";
import type { MetalType } from "@/lib/types";
import { isAuthorizedCron } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

// Live metal spot → quote_cache as CZK per gram (USD/oz × USD/CZK ÷ 31.1035).
//   POST — manual trigger from /settings.
//   GET  — Vercel Cron.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return runSync();
}

export async function POST(request: NextRequest) {
  if (process.env.CRON_SECRET && !isAuthorizedCron(request)) {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && host && !origin.endsWith(host)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }
  return runSync();
}

async function runSync() {
  const supabase = createAdminClient();
  try {
    const [spot, fxRates] = await Promise.all([
      fetchMetalSpotUsdPerOz(),
      loadFxRates(supabase),
    ]);
    const usdCzk = fxRates.get("USD");
    if (!usdCzk) throw new Error("USD/CZK kurz chybí — spusť nejdřív /api/cron/fx");
    if (spot.size === 0) throw new Error("Spot ceny se nepodařilo načíst");

    const now = new Date().toISOString();
    const rows = [...spot.entries()].map(([metal, usdPerOz]) => {
      const czkPerGram = (usdPerOz * usdCzk) / OZT_IN_GRAMS;
      return {
        symbol: SPOT_SYMBOL[metal as MetalType],
        price: czkPerGram,
        currency: "CZK",
        change_pct: null,
        market_cap: null,
        payload: { source: "metal-spot", metal, usdPerOz, usdCzk },
        fetched_at: now,
      };
    });

    const { error } = await supabase.from("quote_cache").upsert(rows, { onConflict: "symbol" });
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      metals: Object.fromEntries([...spot.entries()]),
      usdCzk,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
