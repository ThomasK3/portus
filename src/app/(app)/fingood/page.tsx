import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { NewLoanForm } from "./NewLoanForm";
import { LoanCard } from "./LoanCard";
import { loanMetrics } from "@/lib/fingood";
import { fmtMoney } from "@/lib/format";
import type { FingoodLoan } from "@/lib/types";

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
  const { data: loansData } = await supabase
    .from("fingood_loans")
    .select("*")
    .order("invested_at", { ascending: false });

  const loans = (loansData ?? []) as FingoodLoan[];
  const metrics = loans.map((l) => ({ loan: l, m: loanMetrics(l) }));

  const totalPrincipal = loans.reduce((s, l) => s + l.principal, 0);
  const totalReceivedInterest = metrics.reduce((s, x) => s + x.m.receivedInterest, 0);
  const totalExposure = metrics.reduce((s, x) => s + x.m.remainingExposure, 0);

  return (
    <>
      <PageHeader
        title="Fingood"
        subtitle="P2B půjčky — úrok a splátky se dopočítávají automaticky z jistiny, sazby p.a. a počtu měsíců od data investice."
        iconSymbol="fingood"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Investovaná jistina" value={fmtMoney(totalPrincipal)} accent />
        <StatCard label="Přijatý úrok (dopočet)" value={fmtMoney(totalReceivedInterest)} />
        <StatCard label="Zbývající expozice" value={fmtMoney(totalExposure)} />
      </div>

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
              }}
            />
          ))}
        </div>

        <Card>
          <CardLabel>Nová půjčka</CardLabel>
          <div className="mt-4">
            <NewLoanForm />
          </div>
        </Card>
      </div>
    </>
  );
}
