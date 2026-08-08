import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { t212, cleanTicker, t212TypeToAssetClass, type T212Instrument } from "@/lib/t212";
import { loadFxRates } from "@/lib/fx";
import { isAuthorizedCron } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Pull T212 read-only data → upsert into trades + quote_cache. Idempotent via the
// (source, external_id) unique constraint.
//   POST — manual trigger from /settings (same-origin browser call).
//   GET  — Vercel Cron (Bearer CRON_SECRET), since crons issue GET requests.
// mode=light skips the slow, rate-limited order history (used by on-open refresh).
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return runSync(request.nextUrl.searchParams.get("mode") === "light");
}

export async function POST(request: NextRequest) {
  // UI button passes no bearer; block cross-origin callers.
  if (process.env.CRON_SECRET && !isAuthorizedCron(request)) {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && host && !origin.endsWith(host)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }
  return runSync(request.nextUrl.searchParams.get("mode") === "light");
}

async function runSync(light = false) {
  const supabase = createAdminClient();

  try {
    const [cash, account, portfolio, instruments] = await Promise.all([
      t212.cash(),
      t212.accountInfo().catch(() => null),
      t212.portfolio(),
      t212.instruments(),
    ]);

    const meta = new Map<string, T212Instrument>();
    for (const inst of instruments) meta.set(inst.ticker, inst);

    // Current holdings → quote_cache. T212's own averagePrice/quantity are the
    // authoritative source of truth (already correct across splits & FX), so we
    // stash them in the payload rather than reconstructing avg cost from fills.
    const quoteRows = portfolio.map((p) => {
      const inst = meta.get(p.ticker);
      return {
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
      const { error } = await supabase
        .from("quote_cache")
        .upsert(quoteRows, { onConflict: "symbol" });
      if (error) throw error;
    }

    // Account summary (authoritative account value, P/L). Partial upsert keeps
    // dividends_total untouched on a light sync.
    const accountRow: Record<string, unknown> = {
      id: 1,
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

    if (light) {
      await supabase.from("t212_account").upsert(accountRow, { onConflict: "id" });
      await supabase.from("sync_state").upsert(
        { source: "t212", last_synced_at: new Date().toISOString() },
        { onConflict: "source" },
      );
      return NextResponse.json({ ok: true, mode: "light", positions: portfolio.length });
    }

    // --- Full sync below: dividends total + order history ---
    // Dividends total (best-effort, capped pagination). Amounts are in CZK.
    try {
      let divTotal = 0;
      let cursor: number | undefined;
      let guard = 0;
      for (;;) {
        const page = await t212.dividends({ cursor, limit: 50 });
        for (const d of page.items) divTotal += Number(d.amount) || 0;
        guard += 1;
        if (!page.nextPagePath || guard > 20) break;
        const m = page.nextPagePath.match(/cursor=(\d+)/);
        cursor = m ? Number(m[1]) : undefined;
        if (cursor === undefined) break;
      }
      accountRow.dividends_total = divTotal;
    } catch {
      // leave dividends_total as-is on failure
    }
    await supabase.from("t212_account").upsert(accountRow, { onConflict: "id" });

    // Order history → trades. Best-effort: positions above are the authoritative
    // holdings, fills are only the expandable per-buy breakdown. T212 rate-limits
    // /equity/history/orders very hard, so a failure here must NOT fail the sync.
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
          // Prefer instrument metadata currency: LSE stocks are quoted in GBX
          // (pence) but the order's `currency` field says "GBP" — using it would
          // overstate those trades 100×. Metadata correctly reports GBX.
          const currency = inst?.currencyCode ?? o.currency ?? o.instrument?.currency ?? "USD";
          const side = o.side ? o.side.toLowerCase() : qty >= 0 ? "buy" : "sell";
          const executedAt = f.filledAt ?? o.createdAt;
          const taxes = (f.walletImpact?.taxes ?? []).reduce((s, t) => s + (t.quantity ?? 0), 0);

          tradeRows.push({
            source: "t212",
            external_id: `fill-${f.id}`, // fill id is unique per execution (dedup)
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
      // Rate-limited or partial — keep whatever we collected and carry on.
      historyNote = `historie částečná: ${err instanceof Error ? err.message : String(err)}`;
    }

    if (tradeRows.length) {
      const { error } = await supabase
        .from("trades")
        .upsert(tradeRows, { onConflict: "source,external_id" });
      if (error) throw error;
    }

    await supabase.from("sync_state").upsert(
      {
        source: "t212",
        last_synced_at: new Date().toISOString(),
        last_error: historyNote,
      },
      { onConflict: "source" },
    );

    return NextResponse.json({
      ok: true,
      positions: portfolio.length,
      tradesUpserted: tradeRows.length,
      freeCash: cash.free,
      historyNote,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await supabase.from("sync_state").upsert(
      { source: "t212", last_synced_at: new Date().toISOString(), last_error: message },
      { onConflict: "source" },
    );
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

// Latest known rate for a currency (we don't have per-second history; the frozen
// rate at execution is an approximation from the daily fixing available today).
function fxRateFor(rates: Map<string, number>, currency: string): number | null {
  const cur = currency.toUpperCase();
  if (cur === "CZK") return 1;
  if (cur === "GBX") {
    const gbp = rates.get("GBP");
    return gbp ? gbp / 100 : null;
  }
  return rates.get(cur) ?? null;
}
