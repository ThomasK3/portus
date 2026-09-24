import { createClient } from "@/lib/supabase/server";
import { valuePortfolio } from "@/lib/valuation";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { MonthPicker } from "@/components/MonthPicker";
import { PrintButton } from "@/components/PrintButton";
import { buildMonthlyReport, availableReportMonths } from "@/lib/report";
import type { HistoryInputs } from "@/lib/history";
import { fmtMoney } from "@/lib/format";
import type {
  PortfolioSnapshot,
  Trade,
  MetalHolding,
  FingoodLoan,
  FingoodCashflow,
  RealEstate,
  T212DividendRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Měsíční report" iconSymbol="MR" />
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
    { data: dividends },
  ] = await Promise.all([
    valuePortfolio(supabase),
    supabase.from("portfolio_snapshots").select("*").order("taken_at", { ascending: true }),
    supabase.from("trades").select("*"),
    supabase.from("metal_holdings").select("*"),
    supabase.from("fingood_loans").select("*"),
    supabase.from("fingood_cashflows").select("*"),
    supabase.from("real_estate").select("*"),
    supabase.from("t212_dividends").select("*"),
  ]);

  const snaps = (snapshots ?? []) as PortfolioSnapshot[];
  const months = availableReportMonths(snaps);
  const { m } = await searchParams;
  const selected = m && months.includes(m) ? m : months[0];

  if (!selected) {
    return (
      <>
        <PageHeader title="Měsíční report" iconSymbol="MR" />
        <Card>
          <p className="text-sm text-muted">
            Zatím žádné snapshoty — report se objeví, jakmile poběží denní snapshoty portfolia.
          </p>
        </Card>
      </>
    );
  }

  const { totals } = valuation;
  const history: HistoryInputs = {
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

  const report = buildMonthlyReport({
    month: selected,
    snapshots: snaps,
    history,
    dividends: (dividends ?? []) as T212DividendRow[],
    loans: history.loans,
    realEstate: history.realEstate,
  });

  return (
    <>
      <PageHeader
        title="Měsíční report"
        subtitle={report.label}
        iconSymbol="MR"
        actions={
          <div className="flex items-center gap-2">
            <MonthPicker months={months} selected={selected} />
            <PrintButton documentTitle={`Portus – report – ${report.label}`} />
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Hodnota na konci" value={fmtMoney(report.endValue)} accent sensitive />
        <StatCard
          label="Změna za měsíc"
          value={fmtMoney(report.change)}
          sensitive
          sub={<ChangeBadge pct={report.changePct} />}
        />
        <StatCard
          label="Tržní zisk"
          value={fmtMoney(report.marketGain)}
          sensitive
          sub={<span className="text-muted">bez vkladů/výběrů</span>}
        />
        <StatCard
          label="Nový kapitál"
          value={fmtMoney(report.netInvested)}
          sensitive
          sub={<span className="text-muted">vklady − výběry</span>}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardLabel>Podle tříd (konec měsíce)</CardLabel>
          <ul className="mt-4 space-y-3">
            {report.byClass
              .filter((c) => c.end !== 0 || c.change !== 0)
              .map((c) => (
                <li key={c.key} className="flex items-center justify-between text-sm">
                  <span>{c.label}</span>
                  <span className="flex items-center gap-3">
                    <span className="tnum sensitive text-muted">{fmtMoney(c.end)}</span>
                    <span
                      className="tnum sensitive w-24 text-right font-medium"
                      style={{ color: c.change >= 0 ? "var(--color-up)" : "var(--color-down)" }}
                    >
                      {c.change >= 0 ? "+" : ""}
                      {fmtMoney(c.change)}
                    </span>
                  </span>
                </li>
              ))}
          </ul>
        </Card>

        <Card>
          <CardLabel>Příjem v měsíci</CardLabel>
          <ul className="mt-4 space-y-3 text-sm">
            <li className="flex items-center justify-between">
              <span>Dividendy</span>
              <span className="tnum sensitive font-medium">{fmtMoney(report.income.dividends)}</span>
            </li>
            <li className="flex items-center justify-between">
              <span>Fingood úrok</span>
              <span className="tnum sensitive font-medium">{fmtMoney(report.income.fingood)}</span>
            </li>
            <li className="flex items-center justify-between">
              <span>Nemovitost</span>
              <span className="tnum sensitive font-medium">{fmtMoney(report.income.realEstate)}</span>
            </li>
            <li className="flex items-center justify-between border-t border-border pt-3">
              <span className="font-medium">Celkem</span>
              <span className="tnum sensitive font-semibold">{fmtMoney(report.income.total)}</span>
            </li>
          </ul>
        </Card>
      </div>

      <p className="mt-4 text-xs text-muted">
        Změna hodnoty = tržní pohyb + nový vložený kapitál. „Tržní zisk“ je změna očištěná o
        vklady/výběry — přibližný výkon za&nbsp;měsíc. Hodnoty vychází z denních snapshotů.
      </p>
    </>
  );
}
