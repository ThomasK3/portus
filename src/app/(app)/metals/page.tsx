import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { ExportMenu } from "@/components/ExportMenu";
import { exportPeriods } from "@/lib/statement";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { MetalForm } from "./MetalForm";
import { MetalCard } from "./MetalCard";
import {
  metalCostCzk,
  metalMarketCzk,
  weightByMetal,
  METAL_LABEL,
  SPOT_SYMBOL,
} from "@/lib/metals";
import { loadFxRates } from "@/lib/fx";
import { AssetValueChart } from "@/components/charts/AssetValueChart";
import { fmtMoney, fmtNumber } from "@/lib/format";
import type { MetalHolding, MetalType } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function MetalsPage() {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Drahé kovy" iconSymbol="Au" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const [{ data: metalsData }, { data: quotes }, fxRates, { data: snapshots }] = await Promise.all([
    supabase.from("metal_holdings").select("*").order("purchased_at", { ascending: false }),
    supabase.from("quote_cache").select("symbol, price").in("symbol", Object.values(SPOT_SYMBOL)),
    loadFxRates(supabase),
    supabase.from("portfolio_snapshots").select("taken_at, metals_value_czk").order("taken_at", { ascending: true }),
  ]);

  const holdings = (metalsData ?? []) as MetalHolding[];

  // Value (spot) vs. purchase cost over time.
  const metalCostAt = (d: string) =>
    holdings.reduce((s, h) => (h.purchased_at <= d ? s + metalCostCzk(h, fxRates) : s), 0);
  const rawHistory = (snapshots ?? []).map((s) => ({
    date: s.taken_at as string,
    value: Number(s.metals_value_czk),
    cost: Math.max(0, Math.round(metalCostAt(s.taken_at as string))),
  }));
  const firstNonZeroMetals = rawHistory.findIndex((p) => p.value > 0);
  const history = firstNonZeroMetals >= 0 ? rawHistory.slice(firstNonZeroMetals) : [];

  // Spot CZK/gram per metal from quote_cache.
  const spotPerGram = new Map<MetalType, number>();
  for (const metal of ["gold", "silver", "platinum", "palladium"] as MetalType[]) {
    const q = (quotes ?? []).find((x) => x.symbol === SPOT_SYMBOL[metal]);
    if (q) spotPerGram.set(metal, Number(q.price));
  }
  const hasAnySpot = spotPerGram.size > 0;

  const totalMarket = holdings.reduce((s, h) => s + metalMarketCzk(h, fxRates, spotPerGram), 0);
  const totalCost = holdings.reduce((s, h) => s + metalCostCzk(h, fxRates), 0);
  const totalGainPct = totalCost > 0 ? ((totalMarket - totalCost) / totalCost) * 100 : null;
  const weights = weightByMetal(holdings);

  return (
    <>
      <PageHeader
        title="Drahé kovy"
        subtitle={
          hasAnySpot
            ? "Aktuální hodnota podle živého spotu (Yahoo Finance), zisk oproti pořizovací ceně."
            : "Zatím v pořizovací ceně — spusť spot v Nastavení pro živé ceny."
        }
        iconSymbol="Au"
        actions={<ExportMenu cls="metals" periods={exportPeriods([...history.map((p) => p.date), ...holdings.map((h) => h.purchased_at)])} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Aktuální hodnota (CZK)"
          value={fmtMoney(totalMarket)}
          accent
          sensitive
          sub={
            <span className="flex items-center gap-2">
              <ChangeBadge pct={totalGainPct} />
              <span className="sensitive">oproti nákupu {fmtMoney(totalCost)}</span>
            </span>
          }
        />
        <StatCard label="Počet nákupů" value={String(holdings.length)} />
        <StatCard
          label="Hmotnost"
          value={
            Object.keys(weights).length === 0 ? (
              "—"
            ) : (
              <span className="text-base">
                {Object.entries(weights)
                  .map(([m, g]) => `${METAL_LABEL[m as MetalType]} ${fmtNumber(g, 1)} g`)
                  .join(" · ")}
              </span>
            )
          }
        />
      </div>

      <Card className="mt-4">
        <CardLabel>Vývoj hodnoty</CardLabel>
        <div className="mt-3">
          <AssetValueChart
            data={history}
            color="#06B6D4"
            costLabel="Pořizovací cena"
            currentValue={totalMarket}
          />
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {holdings.length === 0 && (
            <Card>
              <p className="text-sm text-muted">Zatím žádné kovy. Přidej první nákup vpravo.</p>
            </Card>
          )}
          {holdings.map((h) => {
            const cost = metalCostCzk(h, fxRates);
            const market = metalMarketCzk(h, fxRates, spotPerGram);
            const gainPct = cost > 0 && spotPerGram.has(h.metal) ? ((market - cost) / cost) * 100 : null;
            return (
              <MetalCard
                key={h.id}
                holding={h}
                marketCzk={market}
                costCzk={cost}
                gainPct={gainPct}
              />
            );
          })}
        </div>

        <Card>
          <CardLabel>Nový nákup</CardLabel>
          <div className="mt-4">
            <MetalForm />
          </div>
        </Card>
      </div>
    </>
  );
}
