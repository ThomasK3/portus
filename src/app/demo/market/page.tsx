import { Card, CardLabel } from "@/components/ui/Card";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { AssetIcon } from "@/components/AssetIcon";
import { fmtNumber, fmtCompact } from "@/lib/format";
import { demoMarket } from "@/lib/demo";

export const dynamic = "force-static";

export default function DemoMarket() {
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Market</h1>
      <p className="mb-6 text-sm text-muted">Přehled firem — ukázková data.</p>

      <Card>
        <CardLabel>Největší US firmy</CardLabel>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-muted">
                <th className="py-2 pr-4 font-medium">Symbol</th>
                <th className="py-2 pr-4 font-medium">Název</th>
                <th className="py-2 pr-4 font-medium">Sektor</th>
                <th className="py-2 pr-4 text-right font-medium">Cena</th>
                <th className="py-2 pr-4 text-right font-medium">Změna</th>
                <th className="py-2 pr-4 text-right font-medium">Market cap</th>
              </tr>
            </thead>
            <tbody>
              {demoMarket.map((c) => (
                <tr key={c.symbol} className="border-b border-border/60 hover:bg-card-hover">
                  <td className="py-2 pr-4">
                    <span className="flex items-center gap-2 font-medium">
                      <AssetIcon symbol={c.symbol} src={`https://images.financialmodelingprep.com/symbol/${c.symbol}.png`} size={20} />
                      {c.symbol}
                    </span>
                  </td>
                  <td className="py-2 pr-4">{c.name}</td>
                  <td className="py-2 pr-4 text-muted">{c.sector}</td>
                  <td className="py-2 pr-4 text-right tnum">{fmtNumber(c.price)}</td>
                  <td className="py-2 pr-4 text-right"><ChangeBadge pct={c.changePct} /></td>
                  <td className="py-2 pr-4 text-right tnum">{fmtCompact(c.marketCap)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
