import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createCoinmateClient, coinmateTicker, type CoinmateCreds } from "@/lib/coinmate";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { getConnectionCreds, listConnectedUserIds } from "@/lib/connections";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Coinmate BTC trades + price per user.
//   POST — logged-in user; GET — Vercel Cron for every connected user.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  const ids = await listConnectedUserIds(admin, "coinmate");
  let synced = 0;
  for (const uid of ids) {
    const creds = await credsFor(admin, uid);
    if (creds) {
      await syncCoinmate(admin, uid, creds);
      synced++;
    }
  }
  return NextResponse.json({ ok: true, users: synced });
}

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

    const admin = createAdminClient();
    const creds = await credsFor(admin, user.id);
    if (!creds) return NextResponse.json({ ok: false, error: "Coinmate není připojen v Nastavení." });
    return NextResponse.json(await syncCoinmate(admin, user.id, creds));
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

async function credsFor(admin: SupabaseClient, userId: string): Promise<CoinmateCreds | null> {
  const c = await getConnectionCreds(admin, userId, "coinmate");
  if (!c?.clientId || !c?.publicKey || !c?.privateKey) return null;
  return { clientId: c.clientId, publicKey: c.publicKey, privateKey: c.privateKey };
}

async function syncCoinmate(supabase: SupabaseClient, userId: string, creds: CoinmateCreds) {
  try {
    const { data: state } = await supabase
      .from("sync_state")
      .select("last_nonce")
      .eq("user_id", userId)
      .eq("source", "coinmate")
      .maybeSingle();

    const client = createCoinmateClient(Number(state?.last_nonce ?? 0), creds);

    const ticker = await coinmateTicker("BTC_CZK");
    await supabase.from("quote_cache").upsert(
      {
        user_id: userId,
        symbol: "BTC",
        price: ticker.last,
        currency: "CZK",
        change_pct: null,
        market_cap: null,
        payload: { source: "coinmate", assetClass: "crypto" },
        fetched_at: new Date().toISOString(),
      },
      { onConflict: "user_id,symbol" },
    );

    const tradeRows: Record<string, unknown>[] = [];
    let lastId: string | undefined;
    let guard = 0;
    for (;;) {
      const page = await client.tradeHistory(lastId ? { lastId } : {});
      for (const t of page) {
        const [base, quote] = t.currencyPair.split("_");
        if (base !== "BTC") continue;
        tradeRows.push({
          user_id: userId,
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
        .upsert(tradeRows, { onConflict: "user_id,source,external_id" });
      if (error) throw error;
    }

    await supabase.from("sync_state").upsert(
      {
        user_id: userId,
        source: "coinmate",
        last_nonce: client.lastNonce(),
        last_synced_at: new Date().toISOString(),
        last_error: null,
      },
      { onConflict: "user_id,source" },
    );

    return { ok: true, btcPrice: ticker.last, tradesUpserted: tradeRows.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await supabase.from("sync_state").upsert(
      { user_id: userId, source: "coinmate", last_synced_at: new Date().toISOString(), last_error: message },
      { onConflict: "user_id,source" },
    );
    return { ok: false, error: message };
  }
}
