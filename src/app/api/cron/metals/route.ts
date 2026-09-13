import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fetchMetalSpotUsdPerOz } from "@/lib/metalspot";
import { loadFxRates } from "@/lib/fx";
import { SPOT_SYMBOL, OZT_IN_GRAMS } from "@/lib/metals";
import type { MetalType } from "@/lib/types";
import { isAuthorizedCron } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

// Live metal spot → quote_cache (CZK/gram) per user who holds metals. Spot is
// fetched once; the rows are written for each relevant user.
//   POST — logged-in user; GET — Vercel Cron for every user with metal holdings.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const admin = createAdminClient();
    const { data } = await admin.from("metal_holdings").select("user_id");
    const users = [...new Set((data ?? []).map((r) => r.user_id as string))];
    return runSpot(admin, users);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return runSpot(createAdminClient(), [user.id]);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

async function runSpot(supabase: SupabaseClient, userIds: string[]) {
  try {
    const [spot, fxRates] = await Promise.all([fetchMetalSpotUsdPerOz(), loadFxRates(supabase)]);
    const usdCzk = fxRates.get("USD");
    if (!usdCzk) throw new Error("USD/CZK kurz chybí — spusť nejdřív /api/cron/fx");
    if (spot.size === 0) throw new Error("Spot ceny se nepodařilo načíst");

    const now = new Date().toISOString();
    const baseRows = [...spot.entries()].map(([metal, usdPerOz]) => ({
      symbol: SPOT_SYMBOL[metal as MetalType],
      price: (usdPerOz * usdCzk) / OZT_IN_GRAMS,
      currency: "CZK",
      change_pct: null,
      market_cap: null,
      payload: { source: "metal-spot", metal, usdPerOz, usdCzk },
      fetched_at: now,
    }));

    for (const userId of userIds) {
      const rows = baseRows.map((r) => ({ ...r, user_id: userId }));
      const { error } = await supabase.from("quote_cache").upsert(rows, { onConflict: "user_id,symbol" });
      if (error) throw error;
    }

    return NextResponse.json({ ok: true, users: userIds.length, metals: Object.fromEntries([...spot.entries()]), usdCzk });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
