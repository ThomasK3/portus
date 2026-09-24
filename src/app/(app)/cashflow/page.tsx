import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { CashflowChart } from "@/components/charts/CashflowChart";
import { buildCashflow, CASHFLOW_SERIES } from "@/lib/cashflow";
import { fmtMoney } from "@/lib/format";
import type { FingoodLoan, RealEstate, T212DividendRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function CashflowPage() {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Cashflow" iconSymbol="CF" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const [{ data: dividends }, { data: loans }, { data: realEstate }] = await Promise.all([
    supabase.from("t212_dividends").select("*").order("paid_on", { ascending: true }),
    supabase.from("fingood_loans").select("*"),
    supabase.from("real_estate").select("*"),
  ]);

  const { months, summary } = buildCashflow({
    dividends: (dividends ?? []) as T212DividendRow[],
    loans: (loans ?? []) as FingoodLoan[],
    realEstate: (realEstate ?? []) as RealEstate[],
    historyMonths: 12,
    projectionMonths: 6,
  });

  // Last-12-months total per source (realized only), for the breakdown.
  const realized = months.filter((m) => !m.future).slice(-12);
  const bySource = {
    dividends: realized.reduce((s, m) => s + m.dividends, 0),
    fingood: realized.reduce((s, m) => s + m.fingood, 0),
    realEstate: realized.reduce((s, m) => s + m.realEstate, 0),
  };

  return (
    <>
      <PageHeader
        title="Cashflow"
        subtitle="Měsíční příjem z dividend, Fingood úroků a nemovitostí — realizovaný i výhledový."
        iconSymbol="CF"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Tento měsíc" value={fmtMoney(summary.thisMonth)} accent sensitive />
        <StatCard label="Ø měsíčně (12 měs.)" value={fmtMoney(summary.avgMonthly)} sensitive />
        <StatCard label="Celkem za 12 měsíců" value={fmtMoney(summary.last12Total)} sensitive />
      </div>

      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardLabel>Měsíční příjem</CardLabel>
          <div className="flex items-center gap-3 text-xs text-muted">
            {CASHFLOW_SERIES.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
            <span className="opacity-60">světlé = výhled</span>
          </div>
        </div>
        <div className="mt-3">
          <CashflowChart data={months} avg={summary.avgMonthly} />
        </div>
      </Card>

      <Card className="mt-4">
        <CardLabel>Posledních 12 měsíců podle zdroje</CardLabel>
        <ul className="mt-4 space-y-3">
          {CASHFLOW_SERIES.map((s) => (
            <li key={s.key} className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="tnum sensitive font-medium">{fmtMoney(bySource[s.key])}</span>
            </li>
          ))}
          <li className="flex items-center justify-between border-t border-border pt-3 text-sm">
            <span className="font-medium">Celkem</span>
            <span className="tnum sensitive font-semibold">{fmtMoney(summary.last12Total)}</span>
          </li>
        </ul>
      </Card>
    </>
  );
}
