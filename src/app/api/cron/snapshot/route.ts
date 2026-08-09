import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { valuePortfolio } from "@/lib/valuation";
import { isAuthorizedCron } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Daily portfolio snapshot per user (spec §3). GET = Vercel Cron for every user;
// POST = the logged-in user snapshots on demand.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  const { data } = await admin.auth.admin.listUsers();
  let count = 0;
  for (const u of data?.users ?? []) {
    const snap = await snapshotUser(admin, u.id);
    if (snap) count++;
  }
  return NextResponse.json({ ok: true, users: count });
}

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const snap = await snapshotUser(createAdminClient(), user.id);
  return NextResponse.json({ ok: true, snapshot: snap });
}

async function snapshotUser(admin: SupabaseClient, userId: string) {
  const { totals } = await valuePortfolio(admin, userId);
  if (totals.totalInvestmentsCzk <= 0) return null; // nothing to record yet

  const row = {
    user_id: userId,
    taken_at: new Date().toISOString().slice(0, 10),
    total_value_czk: totals.totalInvestmentsCzk,
    t212_value_czk: totals.t212ValueCzk,
    crypto_value_czk: totals.cryptoValueCzk,
    fingood_value_czk: totals.fingoodValueCzk,
    metals_value_czk: totals.metalsValueCzk,
    real_estate_value_czk: totals.realEstateValueCzk,
    cash_czk: 0,
    total_cost_basis_czk: totals.equityCostBasisCzk,
  };
  const { error } = await admin
    .from("portfolio_snapshots")
    .upsert(row, { onConflict: "user_id,taken_at" });
  if (error) throw error;
  return row;
}
