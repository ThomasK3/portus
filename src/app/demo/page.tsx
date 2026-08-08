import Link from "next/link";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { PortfolioHistoryChart } from "@/components/charts/PortfolioHistoryChart";
import { AllocationPie } from "@/components/charts/AllocationPie";
import { PnlBars } from "@/components/charts/PnlBars";
import { PositionsTable } from "@/components/PositionsTable";
import { AssetIcon } from "@/components/AssetIcon";
import { fmtMoney, fmtNumber, fmtCompact } from "@/lib/format";
import {
  buildDemoHistory,
  demoTotals,
  demoPositions,
  demoTopCompanies,
  demoAnnotations,
} from "@/lib/demo";

export const metadata = { title: "Portus — Demo" };
export const dynamic = "force-static";

// Public showcase with entirely fabricated data. No DB, no login, no real numbers.
export default function DemoPage() {
  const t = demoTotals;
  const history = buildDemoHistory();
  const pnlBars = demoPositions
    .map((p) => ({ symbol: p.symbol, pnl: p.unrealizedCzk ?? 0 }))
    .sort((a, b) => b.pnl - a.pnl);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Portus — ukázka</h1>
          <p className="mt-1 text-sm text-muted">
            Investiční dashboard. Všechna čísla zde jsou <strong>smyšlená</strong>.
          </p>
        </div>
        <span className="rounded-full border border-border px-3 py-1 text-xs text-muted">
          DEMO · smyšlená data
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <StatCard label="Celková hodnota investic" value={fmtMoney(t.total)} accent />
        </div>
        <StatCard label="Trading 212" value={fmtMoney(t.t212ValueCzk)} />
        <StatCard label="Krypto (BTC)" value={fmtMoney(t.cryptoValueCzk)} />
        <StatCard label="Fingood" value={fmtMoney(t.fingoodValueCzk)} />
        <StatCard label="Drahé kovy" value={fmtMoney(t.metalsValueCzk)} />
        <StatCard label="Nerealizovaný zisk (akcie)" value={fmtMoney(t.t212Ppl)} />
      </div>

      <Card className="mt-4">
        <CardLabel>Hodnota portfolia v čase</CardLabel>
        <div className="mt-3">
          <PortfolioHistoryChart data={history} annotations={demoAnnotations} demo />
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardLabel>Alokace</CardLabel>
          <div className="mt-4">
            <AllocationPie
              data={[
                { name: "Trading 212", value: t.t212ValueCzk },
                { name: "Krypto", value: t.cryptoValueCzk },
                { name: "Kovy", value: t.metalsValueCzk },
                { name: "Fingood", value: t.fingoodValueCzk },
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardLabel>Zisk / ztráta po pozicích (CZK)</CardLabel>
          <div className="mt-4">
            <PnlBars data={pnlBars} />
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardLabel>Pozice</CardLabel>
        <div className="mt-3">
          <PositionsTable rows={demoPositions} />
        </div>
      </Card>

      <Card className="mt-4">
        <CardLabel>Největší US firmy</CardLabel>
        <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {demoTopCompanies.map((c) => (
            <div key={c.symbol} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2">
              <span className="flex min-w-0 items-center gap-2">
                <AssetIcon symbol={c.symbol} src={`https://images.financialmodelingprep.com/symbol/${c.symbol}.png`} size={24} />
                <span className="truncate text-sm font-medium">{c.symbol}</span>
              </span>
              <span className="flex shrink-0 items-center gap-3 text-sm">
                <span className="tnum text-muted">{fmtCompact(c.marketCap)}</span>
                <span className="tnum w-16 text-right">{fmtNumber(c.price)}</span>
                <span className="w-16 text-right"><ChangeBadge pct={c.changePct} /></span>
              </span>
            </div>
          ))}
        </div>
      </Card>

      <p className="mt-8 text-center text-xs text-muted">
        Portus · ukázková data ·{" "}
        <Link href="/login" className="hover:underline">přihlášení do reálné appky</Link>
      </p>
    </>
  );
}
