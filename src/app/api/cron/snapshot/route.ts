import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { valuePortfolio } from "@/lib/valuation";
import { isAuthorizedCron } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Daily portfolio snapshot (spec §3 — the most important thing in the spec). One
// row per day; re-running the same day overwrites it. Start this cron on day one:
// none of the source APIs can tell you last quarter's portfolio value.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();

  try {
    const { totals } = await valuePortfolio(supabase);

    // Cash: latest T212 free cash converted to CZK, if we have it. Optional —
    // wired to a store later; kept out of the invested-value total for now.
    const cashCzk = 0;

    const totalCostBasisCzk = totals.equityCostBasisCzk; // crypto/fingood tracked separately
    const takenAt = new Date().toISOString().slice(0, 10);

    const row = {
      taken_at: takenAt,
      total_value_czk: totals.totalInvestmentsCzk + cashCzk,
      t212_value_czk: totals.t212ValueCzk,
      crypto_value_czk: totals.cryptoValueCzk,
      fingood_value_czk: totals.fingoodValueCzk,
      metals_value_czk: totals.metalsValueCzk,
      real_estate_value_czk: totals.realEstateValueCzk,
      cash_czk: cashCzk,
      total_cost_basis_czk: totalCostBasisCzk,
    };

    const { error } = await supabase
      .from("portfolio_snapshots")
      .upsert(row, { onConflict: "taken_at" });
    if (error) throw error;

    return NextResponse.json({ ok: true, snapshot: row });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
