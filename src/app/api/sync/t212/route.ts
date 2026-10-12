import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createT212, cleanTicker, t212TypeToAssetClass, type T212Instrument, type T212Creds } from "@/lib/t212";
import { loadFxRates } from "@/lib/fx";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { getConnectionCreds, listConnectedUserIds } from "@/lib/connections";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Pull one user's T212 data → their rows in trades + quote_cache (per-user via RLS).
//   POST — manual trigger from /settings for the logged-in user.
//   GET  — Vercel Cron: sync every user who connected T212.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  const ids = await listConnectedUserIds(admin, "t212");
  let synced = 0;
  for (const uid of ids) {
    const creds = await credsFor(admin, uid);
    if (creds) {
      await syncT212(admin, uid, creds, false);
      synced++;
    }
  }
  return NextResponse.json({ ok: true, users: synced });
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

    const admin = createAdminClient();
    const creds = await credsFor(admin, user.id);
    if (!creds) return NextResponse.json({ ok: false, error: "T212 není připojeno v Nastavení." });

    const light = request.nextUrl.searchParams.get("mode") === "light";
    return NextResponse.json(await syncT212(admin, user.id, creds, light));
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

async function credsFor(admin: SupabaseClient, userId: string): Promise<T212Creds | null> {
  const c = await getConnectionCreds(admin, userId, "t212");
  if (!c?.apiKey || !c?.apiSecret) return null;
  return { apiKey: c.apiKey, apiSecret: c.apiSecret, base: c.base };
}

async function syncT212(
  supabase: SupabaseClient,
  userId: string,
  creds: T212Creds,
  light: boolean,
) {
  const t212 = createT212(creds);
  try {
    const [cash, account, portfolio, instruments] = await Promise.all([
      t212.cash(),
      t212.accountInfo().catch(() => null),
      t212.portfolio(),
      t212.instruments(),
    ]);

    const meta = new Map<string, T212Instrument>();
    for (const inst of instruments) meta.set(inst.ticker, inst);

    const quoteRows = portfolio.map((p) => {
      const inst = meta.get(p.ticker);
      return {
        user_id: userId,
        symbol: cleanTicker(p.ticker),
        price: p.currentPrice,
        currency: inst?.currencyCode ?? "USD",
        change_pct: null,
        market_cap: null,
        payload: {
          source: "t212",
          ticker: p.ticker,
          quantity: p.quantity,
          avgPrice: p.averagePrice,
          ppl: p.ppl,
          assetClass: t212TypeToAssetClass(inst?.type ?? "STOCK"),
        },
        fetched_at: new Date().toISOString(),
      };
    });
    if (quoteRows.length) {
      const { error } = await supabase.from("quote_cache").upsert(quoteRows, { onConflict: "user_id,symbol" });
      if (error) throw error;
    }

    // Drop positions that are no longer held (fully closed) — the upsert above
    // only refreshes current ones, so closed tickers would otherwise linger with
    // their last quantity. Scoped to T212 rows so crypto/metal quotes are kept.
    const held = quoteRows.map((r) => `"${r.symbol.replace(/"/g, '""')}"`);
    let stale = supabase
      .from("quote_cache")
      .delete()
      .eq("user_id", userId)
      .eq("payload->>source", "t212");
    if (held.length) stale = stale.not("symbol", "in", `(${held.join(",")})`);
    const { error: staleError } = await stale;
    if (staleError) throw staleError;

    const accountRow: Record<string, unknown> = {
      user_id: userId,
      currency: account?.currencyCode ?? "CZK",
      total: cash.total,
      free: cash.free,
      invested: cash.invested,
      ppl: cash.ppl,
      result: cash.result,
      blocked: cash.blocked,
      pie_cash: cash.pieCash,
      updated_at: new Date().toISOString(),
    };

    // Dividends: running total + each individual payment (ticker, amount, date)
    // for the cashflow view. Runs on every sync (light included) — the dividends
    // endpoint is cheap next to order history. Best-effort — never fail over it.
    try {
      let divTotal = 0;
      const divRows: Record<string, unknown>[] = [];
      let cursor: number | undefined;
      let guard = 0;
      for (;;) {
        const page = await t212.dividends({ cursor, limit: 50 });
        for (const d of page.items) {
          divTotal += Number(d.amount) || 0;
          // Only persist payments we can place in time (need a paid date).
          if (d.paidOn) {
            divRows.push({
              user_id: userId,
              ticker: cleanTicker(d.ticker),
              amount: Number(d.amount) || 0,
              currency: d.currency,
              quantity: d.quantity ?? null,
              gross_per_share: d.grossAmountPerShare ?? null,
              paid_on: d.paidOn.slice(0, 10),
            });
          }
        }
        guard += 1;
        if (!page.nextPagePath || guard > 20) break;
        const m = page.nextPagePath.match(/cursor=(\d+)/);
        cursor = m ? Number(m[1]) : undefined;
        if (cursor === undefined) break;
      }
      accountRow.dividends_total = divTotal;
      if (divRows.length) {
        await supabase
          .from("t212_dividends")
          .upsert(divRows, { onConflict: "user_id,ticker,paid_on,amount", ignoreDuplicates: true });
      }
    } catch {
      // leave dividends_total as-is
    }
    await supabase.from("t212_account").upsert(accountRow, { onConflict: "user_id" });

    if (light) {
      await markSynced(supabase, userId, null);
      return { ok: true, mode: "light", positions: portfolio.length };
    }

    // Order history → trades (best-effort; T212 rate-limits this hard).
    const fxRates = await loadFxRates(supabase);
    const tradeRows: Record<string, unknown>[] = [];
    let historyNote: string | null = null;
    try {
      let cursor: number | undefined;
      let guard = 0;
      for (;;) {
        const page = await t212.orders({ cursor, limit: 50 });
        for (const item of page.items) {
          const o = item.order;
          const f = item.fill;
          if (o.status !== "FILLED" || !f) continue;
          const qty = f.quantity ?? o.filledQuantity ?? 0;
          const price = f.price ?? 0;
          if (!qty || !price) continue;

          const inst = meta.get(o.ticker);
          const currency = inst?.currencyCode ?? o.currency ?? o.instrument?.currency ?? "USD";
          const side = o.side ? o.side.toLowerCase() : qty >= 0 ? "buy" : "sell";
          const executedAt = f.filledAt ?? o.createdAt;
          const taxes = (f.walletImpact?.taxes ?? []).reduce((s, t) => s + (t.quantity ?? 0), 0);

          tradeRows.push({
            user_id: userId,
            source: "t212",
            external_id: `fill-${f.id}`,
            symbol: cleanTicker(o.ticker),
            asset_class: t212TypeToAssetClass(inst?.type ?? "STOCK"),
            side,
            quantity: Math.abs(qty),
            price: Math.abs(price),
            currency,
            fee: Math.abs(taxes),
            fx_rate_czk: fxRateFor(fxRates, currency),
            executed_at: executedAt,
          });
        }
        guard += 1;
        if (!page.nextPagePath || guard > 100) break;
        const m = page.nextPagePath.match(/cursor=(\d+)/);
        cursor = m ? Number(m[1]) : undefined;
        if (cursor === undefined) break;
      }
    } catch (err) {
      historyNote = `historie částečná: ${err instanceof Error ? err.message : String(err)}`;
    }

    if (tradeRows.length) {
      const { error } = await supabase
        .from("trades")
        .upsert(tradeRows, { onConflict: "user_id,source,external_id" });
      if (error) throw error;
    }

    await markSynced(supabase, userId, historyNote);
    return {
      ok: true,
      positions: portfolio.length,
      tradesUpserted: tradeRows.length,
      freeCash: cash.free,
      historyNote,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await markSynced(supabase, userId, message);
    return { ok: false, error: message };
  }
}

async function markSynced(supabase: SupabaseClient, userId: string, error: string | null) {
  await supabase.from("sync_state").upsert(
    { user_id: userId, source: "t212", last_synced_at: new Date().toISOString(), last_error: error },
    { onConflict: "user_id,source" },
  );
}

function fxRateFor(rates: Map<string, number>, currency: string): number | null {
  const cur = currency.toUpperCase();
  if (cur === "CZK") return 1;
  if (cur === "GBX") {
    const gbp = rates.get("GBP");
    return gbp ? gbp / 100 : null;
  }
  return rates.get(cur) ?? null;
}
