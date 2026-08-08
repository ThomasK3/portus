import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { fmtMoney, fmtNumber, fmtDate } from "@/lib/format";
import { demoMetals } from "@/lib/demo";

export const dynamic = "force-static";

const COLOR: Record<string, string> = { gold: "#EAB308", silver: "#9CA3AF" };

export default function DemoMetals() {
  const m = demoMetals;
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Drahé kovy</h1>
      <p className="mb-6 text-sm text-muted">Aktuální hodnota podle spotu — ukázková data.</p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Aktuální hodnota"
          value={fmtMoney(m.totalMarket)}
          accent
          sub={<span className="flex items-center gap-2"><ChangeBadge pct={m.totalGainPct} /><span>oproti nákupu {fmtMoney(m.totalCost)}</span></span>}
        />
        <StatCard label="Počet nákupů" value={String(m.holdings.length)} />
        <StatCard label="Kovy" value={<span className="text-base">Zlato · Stříbro</span>} />
      </div>

      <div className="mt-4 space-y-4">
        {m.holdings.map((h, i) => (
          <Card key={i}>
            <div className="flex items-center gap-3">
              <span className="inline-block h-8 w-8 shrink-0 rounded-full" style={{ background: COLOR[h.metal] }} />
              <div>
                <div className="font-medium">{h.desc}</div>
                <div className="text-sm text-muted">{h.label} · {fmtNumber(h.weightG, 2)} g · od {fmtDate(h.purchasedAt)}</div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <Metric label="Zaplaceno" value={fmtMoney(h.costCzk)} />
              <Metric label="Aktuální hodnota" value={fmtMoney(h.marketCzk)} />
              <div>
                <div className="text-xs uppercase tracking-wide text-muted">Zisk</div>
                <div className="mt-0.5 font-medium"><ChangeBadge pct={h.gainPct} /></div>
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
