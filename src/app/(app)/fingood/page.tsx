import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { NewLoanForm } from "./NewLoanForm";
import { AddPaymentForm } from "./AddPaymentForm";
import { loanMetrics } from "@/lib/fingood";
import { fmtMoney, fmtPct, fmtDate } from "@/lib/format";
import type { FingoodLoan, FingoodPayment } from "@/lib/types";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  active: "Aktivní",
  repaid: "Splaceno",
  delayed: "V prodlení",
  default: "Default",
};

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
  const [{ data: loansData }, { data: paymentsData }] = await Promise.all([
    supabase.from("fingood_loans").select("*").order("invested_at", { ascending: false }),
    supabase.from("fingood_payments").select("*"),
  ]);

  const loans = (loansData ?? []) as FingoodLoan[];
  const payments = (paymentsData ?? []) as FingoodPayment[];
  const paymentsByLoan = new Map<string, FingoodPayment[]>();
  for (const p of payments) {
    const arr = paymentsByLoan.get(p.loan_id) ?? [];
    arr.push(p);
    paymentsByLoan.set(p.loan_id, arr);
  }

  const totalPrincipal = loans.reduce((s, l) => s + l.principal, 0);
  const totalInterest = payments.reduce((s, p) => s + p.interest_amount, 0);
  const totalExposure = loans.reduce((s, l) => {
    const paid = (paymentsByLoan.get(l.id) ?? []).reduce((a, p) => a + p.principal_amount, 0);
    return s + Math.max(0, l.principal - paid);
  }, 0);

  return (
    <>
      <PageHeader
        title="Fingood"
        subtitle="P2B půjčky — modelováno jako půjčka, ne asset s tržní cenou. Výnos = XIRR."
        iconSymbol="fingood"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Investovaná jistina" value={fmtMoney(totalPrincipal)} accent />
        <StatCard label="Přijatý úrok" value={fmtMoney(totalInterest)} />
        <StatCard label="Zbývající expozice" value={fmtMoney(totalExposure)} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {loans.length === 0 && (
            <Card>
              <p className="text-sm text-muted">Zatím žádné půjčky. Přidej první vpravo.</p>
            </Card>
          )}
          {loans.map((loan) => {
            const m = loanMetrics(loan, paymentsByLoan.get(loan.id) ?? []);
            return (
              <Card key={loan.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">{loan.project_name}</div>
                    <div className="text-sm text-muted">
                      {loan.borrower ?? "—"} · {loan.interest_rate}&nbsp;% p.a. ·{" "}
                      od {fmtDate(loan.invested_at)}
                    </div>
                  </div>
                  <span className="rounded bg-border/60 px-2 py-1 text-xs text-muted">
                    {STATUS_LABEL[loan.status] ?? loan.status}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <Metric label="Jistina" value={fmtMoney(loan.principal)} />
                  <Metric label="Splaceno" value={fmtMoney(m.repaidPrincipal)} />
                  <Metric label="Přijatý úrok" value={fmtMoney(m.receivedInterest)} />
                  <Metric
                    label="XIRR"
                    value={m.xirr !== null ? fmtPct(m.xirr * 100) : "—"}
                  />
                </div>

                <div className="mt-4 border-t border-border pt-3">
                  <AddPaymentForm loanId={loan.id} />
                </div>
              </Card>
            );
          })}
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

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="tnum mt-0.5 font-medium">{value}</div>
    </div>
  );
}
