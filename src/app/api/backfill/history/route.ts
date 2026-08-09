import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fetchYahooDaily, fetchYahooFx, asOf, type YahooDaily } from "@/lib/yahoo";
import { loanMetrics } from "@/lib/fingood";
import { OZT_IN_GRAMS } from "@/lib/metals";
import { isAuthorizedCron } from "@/lib/cron-auth";
import type { Trade, FingoodLoan, FingoodCashflow, MetalHolding, RealEstate } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const YAHOO_METAL: Record<string, string> = { gold: "GC=F", silver: "SI=F", platinum: "PL=F", palladium: "PA=F" };
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Reconstruct historical portfolio value from Yahoo prices → write weekly snapshots.
// Only USD-quoted equities are reconstructed (they map cleanly to Yahoo); other
// currencies (~small share) are skipped. POST (manual) or GET (cron).
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  const { data } = await admin.auth.admin.listUsers();
  let done = 0;
  for (const u of data?.users ?? []) {
    const r = await run(admin, u.id);
    if (r.ok) done++;
  }
  return NextResponse.json({ ok: true, users: done });
}
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await run(createAdminClient(), user.id));
}

// Split-adjusted holdings on each date for a symbol → {date: holdings}.
function holdingsByDay(fills: Trade[], splits: Map<string, number>): Map<string, number> {
  const events: { day: string; qty?: number; split?: number }[] = [];
  for (const t of fills) events.push({ day: iso(new Date(t.executed_at).getTime()), qty: t.side === "buy" ? t.quantity : -t.quantity });
  for (const [day, f] of splits) events.push({ day, split: f });
  events.sort((a, b) => (a.day < b.day ? -1 : 1));
  const out = new Map<string, number>();
  let h = 0;
  for (const e of events) {
    if (e.split) h *= e.split;
    if (e.qty) h += e.qty;
    out.set(e.day, h);
  }
  return out;
}

async function run(supabase: SupabaseClient, userId: string) {
  try {
    const [{ data: trades }, { data: metals }, { data: loans }, { data: cashflows }, { data: realEstate }] =
      await Promise.all([
        supabase.from("trades").select("*").eq("user_id", userId),
        supabase.from("metal_holdings").select("*").eq("user_id", userId),
        supabase.from("fingood_loans").select("*").eq("user_id", userId),
        supabase.from("fingood_cashflows").select("*").eq("user_id", userId),
        supabase.from("real_estate").select("*").eq("user_id", userId),
      ]);

    const allTrades = (trades ?? []) as Trade[];
    if (allTrades.length === 0) return { ok: false, error: "no trades" };

    const firstMs = Math.min(...allTrades.map((t) => new Date(t.executed_at).getTime()));

    // FX histories (USD/CZK is the main one we need).
    const usdczk = await fetchYahooFx("USDCZK=X", firstMs);
    const fx = (d: string) => asOf(usdczk, d) ?? 21;

    // --- T212: USD equities/ETFs, split-adjusted ---
    const bySymbol = new Map<string, { fills: Trade[]; currency: string }>();
    for (const t of allTrades) {
      if (t.source !== "t212") continue;
      const e = bySymbol.get(t.symbol) ?? { fills: [], currency: t.currency };
      e.fills.push(t);
      bySymbol.set(t.symbol, e);
    }

    const symbolSeries: { holdings: Map<string, number>; closes: Map<string, number> }[] = [];
    let usdSymbols = 0;
    let skipped = 0;
    for (const [symbol, info] of bySymbol) {
      if (info.currency !== "USD") { skipped++; continue; }
      const y: YahooDaily | null = await fetchYahooDaily(symbol, firstMs);
      await sleep(120);
      if (!y || y.closes.size === 0) { skipped++; continue; }
      usdSymbols++;
      symbolSeries.push({ holdings: holdingsByDay(info.fills, y.splits), closes: y.closes });
    }

    // --- Crypto (BTC) ---
    const btcTrades = allTrades.filter((t) => t.asset_class === "crypto");
    const btcHoldings = btcTrades.length ? holdingsByDay(btcTrades, new Map()) : null;
    const btcUsd = btcTrades.length ? (await fetchYahooDaily("BTC-USD", firstMs))?.closes ?? new Map() : new Map();

    // --- Metals ---
    const metalHoldings = (metals ?? []) as MetalHolding[];
    const metalPrices = new Map<string, Map<string, number>>();
    for (const m of new Set(metalHoldings.map((h) => h.metal))) {
      const y = await fetchYahooDaily(YAHOO_METAL[m] ?? "GC=F", firstMs);
      await sleep(120);
      if (y) metalPrices.set(m, y.closes);
    }

    const fgLoans = (loans ?? []) as FingoodLoan[];
    const fgCash = (cashflows ?? []) as FingoodCashflow[];
    const reItems = (realEstate ?? []) as RealEstate[];

    // Weekly grid from first trade to today.
    const rows: Record<string, unknown>[] = [];
    for (let ms = firstMs; ms <= Date.now(); ms += 7 * 864e5) {
      const d = iso(ms);

      let t212 = 0;
      for (const s of symbolSeries) {
        const h = asOf(s.holdings, d) ?? 0;
        if (h <= 1e-9) continue;
        const c = asOf(s.closes, d);
        if (c != null) t212 += h * c * fx(d);
      }

      let crypto = 0;
      if (btcHoldings) {
        const h = asOf(btcHoldings, d) ?? 0;
        const c = asOf(btcUsd, d);
        if (h > 1e-9 && c != null) crypto = h * c * fx(d);
      }

      let metalsVal = 0;
      for (const m of metalHoldings) {
        if (d < iso(new Date(m.purchased_at).getTime())) continue;
        const px = metalPrices.get(m.metal);
        const c = px ? asOf(px, d) : undefined;
        if (c != null) metalsVal += (m.weight_g / OZT_IN_GRAMS) * c * fx(d);
      }

      const asOfDate = new Date(`${d}T23:59:59Z`);
      let fingood = fgCash.filter((c) => c.occurred_at <= d).reduce((s, c) => s + (c.kind === "deposit" ? 1 : -1) * Number(c.amount), 0);
      for (const l of fgLoans) if (new Date(l.invested_at) <= asOfDate) fingood += loanMetrics(l, asOfDate).receivedInterest;
      fingood = Math.max(0, fingood);

      const re = reItems.filter((r) => (r.invested_at ?? r.created_at.slice(0, 10)) <= d).reduce((s, r) => s + Number(r.value_czk), 0);

      rows.push({
        user_id: userId,
        taken_at: d,
        t212_value_czk: Math.round(t212),
        crypto_value_czk: Math.round(crypto),
        metals_value_czk: Math.round(metalsVal),
        fingood_value_czk: Math.round(fingood),
        real_estate_value_czk: Math.round(re),
        total_value_czk: Math.round(t212 + crypto + metalsVal + fingood + re),
        cash_czk: 0,
        total_cost_basis_czk: 0,
      });
    }

    // Upsert in chunks.
    for (let i = 0; i < rows.length; i += 100) {
      const { error } = await supabase.from("portfolio_snapshots").upsert(rows.slice(i, i + 100), { onConflict: "user_id,taken_at" });
      if (error) throw error;
    }

    return { ok: true as const, weeks: rows.length, usdSymbols, skippedSymbols: skipped };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
  }
}
