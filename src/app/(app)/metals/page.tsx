import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { MetalForm } from "./MetalForm";
import { MetalCard } from "./MetalCard";
import { metalValueCzk, metalsValueCzk, weightByMetal, METAL_LABEL } from "@/lib/metals";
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
  const [{ data: metalsData }, fxRates] = await Promise.all([
    supabase.from("metal_holdings").select("*").order("purchased_at", { ascending: false }),
    loadFxRates(supabase),
  ]);

  const holdings = (metalsData ?? []) as MetalHolding[];
  const totalCzk = metalsValueCzk(holdings, fxRates);
  const weights = weightByMetal(holdings);

  return (
    <>
      <PageHeader
        title="Drahé kovy"
        subtitle="Fyzické kovy v pořizovací ceně. Zapiš nákupy mincí a slitků."
        iconSymbol="Au"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Hodnota kovů (CZK)" value={fmtMoney(totalCzk)} accent />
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
          {holdings.map((h) => (
            <MetalCard key={h.id} holding={h} valueCzk={metalValueCzk(h, fxRates)} />
          ))}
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
