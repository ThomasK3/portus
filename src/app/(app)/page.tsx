import { createClient } from "@/lib/supabase/server";
import { valuePortfolio } from "@/lib/valuation";
import { isSupabaseConfigured } from "@/lib/config";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { SetupNotice } from "@/components/SetupNotice";
import { PageHeader } from "@/components/PageHeader";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { ValueChart } from "@/components/charts/ValueChart";
import { AllocationPie } from "@/components/charts/AllocationPie";
import { fmtMoney } from "@/lib/format";
import type { PortfolioSnapshot } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const [valuation, { data: snapshots }] = await Promise.all([
    valuePortfolio(supabase),
    supabase
      .from("portfolio_snapshots")
      .select("*")
      .order("taken_at", { ascending: true }),
  ]);

  const { totals, positions } = valuation;
  const snaps = (snapshots ?? []) as PortfolioSnapshot[];

  const total = totals.totalInvestmentsCzk;
  const chartData = snaps.map((s) => ({ date: s.taken_at, value: s.total_value_czk }));

  // Day-over-day change from the last two snapshots.
  let changePct: number | null = null;
  if (snaps.length >= 2) {
    const prev = snaps[snaps.length - 2].total_value_czk;
    const curr = snaps[snaps.length - 1].total_value_czk;
    if (prev > 0) changePct = ((curr - prev) / prev) * 100;
  }

  const topPositions = [...positions]
    .filter((p) => p.marketValueCzk !== null)
    .sort((a, b) => (b.marketValueCzk ?? 0) - (a.marketValueCzk ?? 0))
    .slice(0, 6);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Souhrn napříč Trading 212, kryptem a Fingood — vše v CZK."
      />

      {/* Bento grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <StatCard
            label="Celková hodnota investic"
            value={fmtMoney(total)}
            accent
            sub={
              <span className="flex items-center gap-2">
                <ChangeBadge pct={changePct} />
                <span>oproti předchozímu snapshotu</span>
              </span>
            }
          />
        </div>
        <StatCard label="Trading 212" value={fmtMoney(totals.t212ValueCzk)} />
        <StatCard label="Krypto (BTC)" value={fmtMoney(totals.cryptoValueCzk)} />
        <StatCard label="Fingood (expozice)" value={fmtMoney(totals.fingoodValueCzk)} />
        <StatCard label="Drahé kovy" value={fmtMoney(totals.metalsValueCzk)} />
        <StatCard label="Nemovitosti" value={fmtMoney(totals.realEstateValueCzk)} />
        <StatCard
          label="Nerealizovaný zisk (akcie)"
          value={fmtMoney(totals.t212ValueCzk - totals.equityCostBasisCzk)}
        />
      </div>

      {/* Value over time */}
      <Card className="mt-4">
        <CardLabel>Hodnota portfolia v čase</CardLabel>
        <div className="mt-3">
          <ValueChart data={chartData} />
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardLabel>Alokace</CardLabel>
          <div className="mt-4">
            <AllocationPie
              data={[
                { name: "Trading 212", value: totals.t212ValueCzk },
                { name: "Krypto", value: totals.cryptoValueCzk },
                { name: "Fingood", value: totals.fingoodValueCzk },
                { name: "Drahé kovy", value: totals.metalsValueCzk },
                { name: "Nemovitosti", value: totals.realEstateValueCzk },
              ]}
            />
          </div>
        </Card>

        <Card>
          <CardLabel>Největší pozice</CardLabel>
          <ul className="mt-4 space-y-3">
            {topPositions.length === 0 && (
              <li className="text-sm text-muted">Zatím žádné pozice.</li>
            )}
            {topPositions.map((p) => (
              <li key={p.symbol} className="flex items-center justify-between text-sm">
                <span className="font-medium">{p.symbol}</span>
                <span className="flex items-center gap-3">
                  <span className="tnum text-muted">{fmtMoney(p.marketValueCzk ?? 0)}</span>
                  <ChangeBadge pct={p.unrealizedPctLocal} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <p className="mt-6 text-xs text-muted">
        Top 15 S&amp;P 500 a market explorer přibydou ve Fázi 2 (viz spec §9).
      </p>
    </>
  );
}
