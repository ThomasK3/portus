import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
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
  const [{ data: metalsData }, { data: quotes }, fxRates] = await Promise.all([
    supabase.from("metal_holdings").select("*").order("purchased_at", { ascending: false }),
    supabase.from("quote_cache").select("symbol, price").in("symbol", Object.values(SPOT_SYMBOL)),
    loadFxRates(supabase),
  ]);

  const holdings = (metalsData ?? []) as MetalHolding[];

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
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Aktuální hodnota (CZK)"
          value={fmtMoney(totalMarket)}
          accent
          sub={
            <span className="flex items-center gap-2">
              <ChangeBadge pct={totalGainPct} />
              <span>oproti nákupu {fmtMoney(totalCost)}</span>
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
