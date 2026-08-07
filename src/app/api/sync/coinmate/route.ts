import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createCoinmateClient, coinmateTicker } from "@/lib/coinmate";
import { isAuthorizedCron } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Pull Coinmate balances/trades (read-only) → upsert BTC trades + current price.
//   POST — manual trigger from /settings.
//   GET  — Vercel Cron (Bearer CRON_SECRET).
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
    // Monotonic nonce: seed from the last value we persisted (spec §2.2).
    const { data: state } = await supabase
      .from("sync_state")
      .select("last_nonce")
      .eq("source", "coinmate")
      .maybeSingle();

    const client = createCoinmateClient(Number(state?.last_nonce ?? 0));

    // Current BTC price (public) → quote_cache. Not marked as a T212 position, so
    // the valuation layer treats it as crypto and reconstructs qty from trades.
    const ticker = await coinmateTicker("BTC_CZK");
    await supabase.from("quote_cache").upsert(
      {
        symbol: "BTC",
        price: ticker.last,
        currency: "CZK",
        change_pct: null,
        market_cap: null,
        payload: { source: "coinmate", assetClass: "crypto" },
        fetched_at: new Date().toISOString(),
      },
      { onConflict: "symbol" },
    );

    // Trade history → trades (BTC only, per spec). Paginate by lastId.
    const tradeRows: Record<string, unknown>[] = [];
    let lastId: string | undefined;
    let guard = 0;

    for (;;) {
      const page = await client.tradeHistory(lastId ? { lastId } : {});
      for (const t of page) {
        const [base, quote] = t.currencyPair.split("_");
        if (base !== "BTC") continue;
        tradeRows.push({
          source: "coinmate",
          external_id: `cm-${t.transactionId}`,
          symbol: "BTC",
          asset_class: "crypto",
          side: t.type.toUpperCase().includes("SELL") ? "sell" : "buy",
          quantity: Math.abs(t.amount),
          price: t.price,
          currency: quote ?? "CZK",
          fee: t.fee ?? 0,
          fx_rate_czk: (quote ?? "CZK") === "CZK" ? 1 : null,
          executed_at: new Date(t.createdTimestamp).toISOString(),
        });
      }
      guard += 1;
      if (page.length < 1000 || guard > 20) break;
      lastId = page[page.length - 1].transactionId;
    }

    if (tradeRows.length) {
      const { error } = await supabase
        .from("trades")
        .upsert(tradeRows, { onConflict: "source,external_id" });
      if (error) throw error;
    }

    await supabase.from("sync_state").upsert(
      {
        source: "coinmate",
        last_nonce: client.lastNonce(),
        last_synced_at: new Date().toISOString(),
        last_error: null,
      },
      { onConflict: "source" },
    );

    return NextResponse.json({
      ok: true,
      btcPrice: ticker.last,
      tradesUpserted: tradeRows.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await supabase.from("sync_state").upsert(
      { source: "coinmate", last_synced_at: new Date().toISOString(), last_error: message },
      { onConflict: "source" },
    );
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
