import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { AllocationPie } from "@/components/charts/AllocationPie";
import { PnlBars } from "@/components/charts/PnlBars";
import { PositionsTable } from "@/components/PositionsTable";
import { fmtMoney } from "@/lib/format";
import { demoT212Account, demoPositions } from "@/lib/demo";

export const dynamic = "force-static";

export default function DemoT212() {
  const a = demoT212Account;
  const pnl = demoPositions.map((p) => ({ symbol: p.symbol, pnl: p.unrealizedCzk ?? 0 })).sort((x, y) => y.pnl - x.pnl);
  const alloc = demoPositions
    .map((p) => ({ name: p.symbol, value: p.marketValueCzk ?? 0 }))
    .sort((x, y) => y.value - x.value);

  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Trading 212</h1>
      <p className="mb-6 text-sm text-muted">Ukázková data.</p>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Hodnota účtu" value={fmtMoney(a.total)} accent sub={<ChangeBadge pct={(a.ppl / a.invested) * 100} />} />
        <StatCard label="Investováno" value={fmtMoney(a.invested)} />
        <StatCard label="Nerealizovaný P/L" value={fmtMoney(a.ppl)} />
        <StatCard label="Realizovaný P/L" value={fmtMoney(a.result)} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Volná hotovost" value={fmtMoney(a.free)} />
        <StatCard label="Blokováno" value={fmtMoney(a.blocked)} />
        <StatCard label="Dividendy (celkem)" value={fmtMoney(a.dividends)} />
        <StatCard label="Počet pozic" value={String(a.positions)} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardLabel>Alokace</CardLabel>
          <div className="mt-4"><AllocationPie data={alloc} /></div>
        </Card>
        <Card>
          <CardLabel>Zisk / ztráta po pozicích (CZK)</CardLabel>
          <div className="mt-4"><PnlBars data={pnl} /></div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardLabel>Pozice</CardLabel>
        <div className="mt-3"><PositionsTable rows={demoPositions} /></div>
      </Card>
    </>
  );
}
