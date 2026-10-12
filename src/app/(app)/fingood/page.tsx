import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { ExportMenu } from "@/components/ExportMenu";
import { exportPeriods } from "@/lib/statement";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Input, Label, Select } from "@/components/forms/Field";
import { NewLoanForm } from "./NewLoanForm";
import { LoanCard } from "./LoanCard";
import { addCashflow, deleteCashflow } from "./actions";
import { loanMetrics, fingoodSummary } from "@/lib/fingood";
import { AssetValueChart } from "@/components/charts/AssetValueChart";
import { cashflowCostAt } from "@/lib/costline";
import { fmtMoney, fmtDate } from "@/lib/format";
import type { FingoodLoan, FingoodCashflow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function FingoodPage() {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Fingood" iconSymbol="fingood" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const [{ data: loansData }, { data: cashflowData }, { data: snapshots }] = await Promise.all([
    supabase.from("fingood_loans").select("*").order("invested_at", { ascending: false }),
    supabase.from("fingood_cashflows").select("*").order("occurred_at", { ascending: false }),
    supabase.from("portfolio_snapshots").select("taken_at, fingood_value_czk").order("taken_at", { ascending: true }),
  ]);

  const loans = (loansData ?? []) as FingoodLoan[];
  const cashflows = (cashflowData ?? []) as FingoodCashflow[];
  const summary = fingoodSummary(loans, cashflows);
  const metrics = loans.map((l) => ({ loan: l, m: loanMetrics(l) }));

  // Value (deposits + interest) vs. deposits (vklady) over time.
  const rawHistory = (snapshots ?? []).map((s) => ({
    date: s.taken_at as string,
    value: Number(s.fingood_value_czk),
    cost: Math.max(0, Math.round(cashflowCostAt(cashflows, s.taken_at as string))),
  }));
  const firstNonZero = rawHistory.findIndex((p) => p.value > 0);
  const history = firstNonZero >= 0 ? rawHistory.slice(firstNonZero) : [];

  return (
    <>
      <PageHeader
        title="Fingood"
        subtitle="Hodnota = vklady + přijatý úrok − výběry. Úrok se počítá čistý — z výnosu se strhává 9% poplatek Fingoodu (zadáváš hrubou projektovou sazbu). Půjčky se po doběhnutí termínu automaticky přepnou na splaceno."
        iconSymbol="fingood"
        actions={<ExportMenu cls="fingood" periods={exportPeriods([
              ...history.map((p) => p.date),
              ...cashflows.map((c) => c.occurred_at),
              ...loans.map((l) => l.invested_at),
            ])} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Celková hodnota" value={fmtMoney(summary.totalValue)} accent sensitive />
        <StatCard label="Aktivní expozice" value={fmtMoney(summary.activeExposure)} sensitive />
        <StatCard
          label="Volná hotovost"
          value={fmtMoney(summary.freeCash)}
          sensitive
          sub={summary.freeCash < 0 ? "Zkontroluj vklady — chybí záznam?" : "nezainvestováno"}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Vklady (kapitál)" value={fmtMoney(summary.deposits)} sensitive />
        <StatCard label="Přijatý úrok (dopočet)" value={fmtMoney(summary.interestReceived)} sensitive />
        <StatCard label="Výběry" value={fmtMoney(summary.withdrawals)} sensitive />
      </div>

      <Card className="mt-4">
        <CardLabel>Vývoj hodnoty</CardLabel>
        <div className="mt-3">
          <AssetValueChart
            data={history}
            color="#F59E0B"
            costLabel="Vklady (kapitál)"
            currentValue={summary.totalValue}
          />
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {loans.length === 0 && (
            <Card>
              <p className="text-sm text-muted">Zatím žádné půjčky. Přidej první vpravo.</p>
            </Card>
          )}
          {metrics.map(({ loan, m }) => (
            <LoanCard
              key={loan.id}
              loan={loan}
              m={{
                monthsElapsed: m.monthsElapsed,
                termMonths: m.termMonths,
                monthlyInterest: m.monthlyInterest,
                receivedInterest: m.receivedInterest,
                remainingExposure: m.remainingExposure,
                maturityDate: m.maturityDate ? m.maturityDate.toISOString() : null,
                progressPct: m.progressPct,
                status: m.status,
                autoRepaid: m.autoRepaid,
              }}
            />
          ))}
        </div>

        <div className="space-y-4">
          <Card>
            <CardLabel>Nová půjčka</CardLabel>
            <div className="mt-4">
              <NewLoanForm />
            </div>
          </Card>

          <Card>
            <CardLabel>Vklad / výběr</CardLabel>
            <p className="mb-3 mt-1 text-xs text-muted">
              Jen reálné převody z/na banku. Reinvestici vrácené jistiny nezadávej.
            </p>
            <form action={addCashflow} className="grid grid-cols-2 gap-3">
              <div>
                <Label>Typ</Label>
                <Select name="kind" defaultValue="deposit">
                  <option value="deposit">Vklad</option>
                  <option value="withdrawal">Výběr</option>
                </Select>
              </div>
              <div>
                <Label>Datum</Label>
                <Input type="date" name="occurred_at" required />
              </div>
              <div className="col-span-2">
                <Label>Částka (CZK)</Label>
                <Input type="number" name="amount" step="0.01" required />
              </div>
              <div className="col-span-2">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white"
                >
                  Přidat
                </button>
              </div>
            </form>

            {cashflows.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
                {cashflows.slice(0, 8).map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2">
                    <span className="text-muted">
                      {c.kind === "deposit" ? "Vklad" : "Výběr"} · {fmtDate(c.occurred_at)}
                    </span>
                    <span className="flex items-center gap-2">
                      <span
                        className="tnum"
                        style={{
                          color:
                            c.kind === "deposit" ? "var(--color-up)" : "var(--color-down)",
                        }}
                      >
                        {c.kind === "deposit" ? "+" : "−"}
                        {fmtMoney(c.amount)}
                      </span>
                      <form action={deleteCashflow}>
                        <input type="hidden" name="id" value={c.id} />
                        <button
                          type="submit"
                          className="text-muted hover:text-[var(--color-down)]"
                          aria-label="Smazat"
                        >
                          ✕
                        </button>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
