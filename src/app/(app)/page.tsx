import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { valuePortfolio } from "@/lib/valuation";
import { isSupabaseConfigured } from "@/lib/config";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { SetupNotice } from "@/components/SetupNotice";
import { PageHeader } from "@/components/PageHeader";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { PortfolioHistoryChart } from "@/components/charts/PortfolioHistoryChart";
import { AllocationPie } from "@/components/charts/AllocationPie";
import { TopSp500 } from "@/components/TopSp500";
import { AutoSync } from "@/components/AutoSync";
import { PrivacyToggle } from "@/components/PrivacyToggle";
import { ExportMenu } from "@/components/ExportMenu";
import { exportPeriods } from "@/lib/statement";
import { AlertsPanel } from "@/components/AlertsPanel";
import { buildAlerts, type AlertSyncState } from "@/lib/alerts";
import { fmtMoney, fmtPct } from "@/lib/format";
import { buildValueHistory, buildInvestedCashflows, type HistoryInputs } from "@/lib/history";
import { xirr } from "@/lib/xirr";
import type {
  PortfolioSnapshot,
  Trade,
  MetalHolding,
  FingoodLoan,
  FingoodCashflow,
  RealEstate,
  ChartAnnotation,
} from "@/lib/types";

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
  const [
    valuation,
    { data: snapshots },
    { data: trades },
    { data: metals },
    { data: loans },
    { data: cashflows },
    { data: realEstate },
    { data: annotations },
    { data: syncStates },
  ] = await Promise.all([
    valuePortfolio(supabase),
    supabase.from("portfolio_snapshots").select("*").order("taken_at", { ascending: true }),
    supabase.from("trades").select("*"),
    supabase.from("metal_holdings").select("*"),
    supabase.from("fingood_loans").select("*"),
    supabase.from("fingood_cashflows").select("*"),
    supabase.from("real_estate").select("*"),
    supabase.from("chart_annotations").select("*").order("start_date", { ascending: false }),
    supabase.from("sync_state").select("source, last_synced_at, last_error"),
  ]);

  const { totals, positions } = valuation;
  const snaps = (snapshots ?? []) as PortfolioSnapshot[];

  const alerts = buildAlerts({
    loans: (loans ?? []) as FingoodLoan[],
    syncStates: (syncStates ?? []) as AlertSyncState[],
    snapshots: snaps,
  });

  const total = totals.totalInvestmentsCzk;
  const historyInputs: HistoryInputs = {
    trades: (trades ?? []) as Trade[],
    metals: (metals ?? []) as MetalHolding[],
    loans: (loans ?? []) as FingoodLoan[],
    cashflows: (cashflows ?? []) as FingoodCashflow[],
    realEstate: (realEstate ?? []) as RealEstate[],
    snapshots: snaps,
    fxRates: valuation.fxRates,
    current: {
      t212: totals.t212ValueCzk,
      crypto: totals.cryptoValueCzk,
      fingood: totals.fingoodValueCzk,
      metals: totals.metalsValueCzk,
      realEstate: totals.realEstateValueCzk,
    },
  };
  const historyData = buildValueHistory(historyInputs);

  // Money-weighted annualized return (XIRR) on invested capital, since inception.
  const xirrRate = xirr(buildInvestedCashflows(historyInputs));

  // Day-over-day change from the last two snapshots.
  let changePct: number | null = null;
  if (snaps.length >= 2) {
    const prev = snaps[snaps.length - 2].total_value_czk;
    const curr = snaps[snaps.length - 1].total_value_czk;
    if (prev > 0) changePct = ((curr - prev) / prev) * 100;
  }

  // Export periods for the whole-portfolio statement: any month with a snapshot or activity.
  const exportDates = [
    ...snaps.filter((s) => Number(s.total_value_czk) > 0).map((s) => s.taken_at),
    ...historyInputs.trades.map((t) => t.executed_at),
    ...historyInputs.metals.map((h) => h.purchased_at),
    ...historyInputs.loans.map((l) => l.invested_at),
    ...historyInputs.cashflows.map((c) => c.occurred_at),
    ...historyInputs.realEstate.map((r) => r.invested_at ?? r.created_at),
  ];

  const topPositions = [...positions]
    .filter((p) => p.marketValueCzk !== null)
    .sort((a, b) => (b.marketValueCzk ?? 0) - (a.marketValueCzk ?? 0))
    .slice(0, 6);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Souhrn napříč Trading 212, kryptem, Fingood, kovy a nemovitostmi — vše v CZK."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu cls="all" periods={exportPeriods(exportDates)} />
            <AutoSync />
            <PrivacyToggle />
          </div>
        }
      />

      <AlertsPanel alerts={alerts} />

      {/* Bento grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <StatCard
            label="Celková hodnota investic"
            value={fmtMoney(total)}
            accent
            sensitive
            sub={
              <span className="flex items-center gap-2">
                <ChangeBadge pct={changePct} />
                <span>oproti předchozímu snapshotu</span>
              </span>
            }
          />
        </div>
        <StatCard label="Trading 212" value={fmtMoney(totals.t212ValueCzk)} sensitive />
        <StatCard label="Krypto (BTC)" value={fmtMoney(totals.cryptoValueCzk)} sensitive />
        <StatCard label="Fingood" value={fmtMoney(totals.fingoodValueCzk)} sensitive />
        <StatCard label="Drahé kovy" value={fmtMoney(totals.metalsValueCzk)} sensitive />
        <StatCard label="Nemovitosti" value={fmtMoney(totals.realEstateValueCzk)} sensitive />
        <StatCard label="Nerealizovaný zisk (akcie)" value={fmtMoney(totals.t212Ppl)} sensitive />
        <StatCard
          label="Výnos p.a. (XIRR)"
          value={xirrRate == null ? "—" : fmtPct(xirrRate * 100)}
          sub={<span className="text-muted">od začátku · celé portfolio</span>}
        />
      </div>

      {/* Value over time */}
      <Card className="mt-4">
        <CardLabel>Hodnota portfolia v čase</CardLabel>
        <div className="mt-3">
          <PortfolioHistoryChart
            data={historyData}
            annotations={(annotations ?? []) as ChartAnnotation[]}
          />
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
                  <span className="tnum sensitive text-muted">{fmtMoney(p.marketValueCzk ?? 0)}</span>
                  <ChangeBadge pct={p.unrealizedPctLocal} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4">
        <Suspense
          fallback={
            <Card>
              <CardLabel>Největší US firmy</CardLabel>
              <p className="mt-3 text-sm text-muted">Načítám tržní data…</p>
            </Card>
          }
        >
          <TopSp500 />
        </Suspense>
      </div>
    </>
  );
}
