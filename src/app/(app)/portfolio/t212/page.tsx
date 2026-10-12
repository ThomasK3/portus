import { createClient } from "@/lib/supabase/server";
import { valuePortfolio } from "@/lib/valuation";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { ExportMenu } from "@/components/ExportMenu";
import { exportPeriods } from "@/lib/statement";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { PositionsTable } from "@/components/PositionsTable";
import { AllocationPie } from "@/components/charts/AllocationPie";
import { PnlBars } from "@/components/charts/PnlBars";
import { AssetValueChart } from "@/components/charts/AssetValueChart";
import { ExportPositionsButton } from "@/components/ExportPositionsButton";
import { toRows } from "@/lib/rows";
import { tradeCostAt } from "@/lib/costline";
import { fmtMoney, fmtDate } from "@/lib/format";
import type { T212Account, Trade } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function T212Page() {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Trading 212" iconSymbol="T2" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const [{ positions }, { data: acc }, { data: sync }, { data: snapshots }, { data: t212Trades }] =
    await Promise.all([
      valuePortfolio(supabase),
      supabase.from("t212_account").select("*").maybeSingle(),
      supabase.from("sync_state").select("*").eq("source", "t212").maybeSingle(),
      supabase.from("portfolio_snapshots").select("taken_at, t212_value_czk").order("taken_at", { ascending: true }),
      supabase.from("trades").select("*").eq("source", "t212"),
    ]);

  const account = acc as T212Account | null;

  // Value history + cumulative invested (cost basis) per date.
  const trades = (t212Trades ?? []) as Trade[];
  const rawHistory = (snapshots ?? []).map((s) => ({
    date: s.taken_at as string,
    value: Number(s.t212_value_czk),
    cost: Math.max(0, Math.round(tradeCostAt(trades, s.taken_at as string))),
  }));
  const firstNonZero = rawHistory.findIndex((p) => p.value > 0);
  const history = firstNonZero >= 0 ? rawHistory.slice(firstNonZero) : [];
  const equities = positions.filter((p) => p.assetClass !== "crypto");
  const rows = toRows(equities);

  // Open positions → CSV export (name, size, avg buy, value, gain, held since).
  const exportRows = rows.map((r) => ({
    symbol: r.symbol,
    quantity: r.openQuantity,
    avgCost: r.avgCost,
    currency: r.currency,
    currentPrice: r.currentPrice,
    valueCzk: r.marketValueCzk,
    gainCzk: r.unrealizedCzk,
    gainPct: r.unrealizedPctLocal,
    since: r.episodes.find((e) => e.open)?.start ?? null,
  }));

  const pplPct =
    account?.invested && account.invested > 0 && account.ppl != null
      ? (account.ppl / account.invested) * 100
      : null;

  // Allocation: top holdings by market value + "ostatní".
  const byValue = [...equities]
    .filter((p) => p.marketValueCzk !== null)
    .sort((a, b) => (b.marketValueCzk ?? 0) - (a.marketValueCzk ?? 0));
  const topAlloc = byValue.slice(0, 8).map((p) => ({ name: p.symbol, value: p.marketValueCzk ?? 0 }));
  const restAlloc = byValue.slice(8).reduce((s, p) => s + (p.marketValueCzk ?? 0), 0);
  if (restAlloc > 0) topAlloc.push({ name: "Ostatní", value: restAlloc });

  // P/L per position: 6 biggest gains + 6 biggest losses.
  const byPnl = [...equities]
    .filter((p) => p.unrealizedCzk !== null)
    .sort((a, b) => (b.unrealizedCzk ?? 0) - (a.unrealizedCzk ?? 0));
  const pnlBars = [...byPnl.slice(0, 6), ...byPnl.slice(-6)]
    .filter((p, i, arr) => arr.findIndex((x) => x.symbol === p.symbol) === i)
    .map((p) => ({ symbol: p.symbol, pnl: p.unrealizedCzk ?? 0 }));

  return (
    <>
      <PageHeader
        title="Trading 212"
        subtitle={
          sync?.last_synced_at
            ? `Poslední sync: ${fmtDate(sync.last_synced_at)}`
            : "Zatím nesynchronizováno — spusť v Nastavení."
        }
        iconSymbol="T2"
        actions={<ExportMenu cls="t212" periods={exportPeriods([...history.map((p) => p.date), ...trades.map((t) => t.executed_at)])} />}
      />

      {sync?.last_error && (
        <Card className="mb-4">
          <p className="text-sm" style={{ color: "var(--color-down)" }}>
            Poznámka ze syncu: {sync.last_error}
          </p>
        </Card>
      )}

      {/* Account stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Hodnota účtu"
          value={fmtMoney(account?.total ?? 0)}
          accent
          sensitive
          sub={
            <span className="flex items-center gap-2">
              <ChangeBadge pct={pplPct} />
              <span>nerealizovaný</span>
            </span>
          }
        />
        <StatCard label="Investováno" value={fmtMoney(account?.invested ?? 0)} sensitive />
        <StatCard label="Nerealizovaný P/L" value={fmtMoney(account?.ppl ?? 0)} sensitive />
        <StatCard label="Realizovaný P/L" value={fmtMoney(account?.result ?? 0)} sensitive />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Volná hotovost" value={fmtMoney(account?.free ?? 0)} sensitive />
        <StatCard label="Blokováno" value={fmtMoney(account?.blocked ?? 0)} sensitive />
        <StatCard label="Dividendy (celkem)" value={fmtMoney(account?.dividends_total ?? 0)} sensitive />
        <StatCard label="Počet pozic" value={String(equities.length)} />
      </div>

      <Card className="mt-4">
        <CardLabel>Vývoj hodnoty</CardLabel>
        <div className="mt-3">
          <AssetValueChart
            data={history}
            color="#6366F1"
            costLabel="Investováno (cena nákupů)"
            currentValue={account?.total ?? undefined}
          />
        </div>
      </Card>

      {/* Charts */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardLabel>Alokace</CardLabel>
          <div className="mt-4">
            <AllocationPie data={topAlloc} />
          </div>
        </Card>
        <Card>
          <CardLabel>Zisk / ztráta po pozicích (CZK)</CardLabel>
          <div className="mt-4">
            <PnlBars data={pnlBars} />
          </div>
        </Card>
      </div>

      {/* Positions */}
      <Card className="mt-4">
        <div className="flex items-center justify-between">
          <CardLabel>Pozice</CardLabel>
          <ExportPositionsButton rows={exportRows} />
        </div>
        <div className="mt-3">
          <PositionsTable rows={rows} />
        </div>
      </Card>
    </>
  );
}
