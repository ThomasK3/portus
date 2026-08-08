import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { fmtMoney, fmtDate } from "@/lib/format";
import { demoFingood } from "@/lib/demo";

export const dynamic = "force-static";

export default function DemoFingood() {
  const { summary, loans } = demoFingood;
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Fingood</h1>
      <p className="mb-6 text-sm text-muted">P2B půjčky — ukázková data.</p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Celková hodnota" value={fmtMoney(summary.totalValue)} accent />
        <StatCard label="Aktivní expozice" value={fmtMoney(summary.activeExposure)} />
        <StatCard label="Volná hotovost" value={fmtMoney(summary.freeCash)} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Vklady (kapitál)" value={fmtMoney(summary.deposits)} />
        <StatCard label="Přijatý úrok" value={fmtMoney(summary.interestReceived)} />
        <StatCard label="Výběry" value={fmtMoney(summary.withdrawals)} />
      </div>

      <div className="mt-4 space-y-4">
        {loans.map((l) => (
          <Card key={l.id}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-medium">{l.name}</div>
                <div className="text-sm text-muted">
                  {l.id} · {l.rate}&nbsp;% p.a. · {l.term} měs. · splatnost {fmtDate(l.maturity)}
                </div>
              </div>
              <span className="rounded bg-border/60 px-2 py-1 text-xs text-muted">{l.status}</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Metric label="Jistina" value={fmtMoney(l.principal)} />
              <Metric label="Měsíční úrok" value={fmtMoney(l.monthly)} />
              <Metric label="Přijatý úrok" value={fmtMoney(l.received)} />
              <Metric label="Zbývající expozice" value={fmtMoney(l.remaining)} />
            </div>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs text-muted">
                <span>{Math.round((l.progress / 100) * l.term)} / {l.term} měsíců</span>
                <span>{l.progress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-border">
                <div className="h-full rounded-full" style={{ width: `${l.progress}%`, background: "var(--color-accent)" }} />
              </div>
            </div>
          </Card>
        ))}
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
