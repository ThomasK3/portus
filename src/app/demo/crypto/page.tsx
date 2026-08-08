import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { fmtMoney, fmtNumber, fmtDate } from "@/lib/format";
import { demoCrypto } from "@/lib/demo";

export const dynamic = "force-static";

export default function DemoCrypto() {
  const c = demoCrypto;
  const gainPct = ((c.currentCzk - c.avgCzk) / c.avgCzk) * 100;
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Krypto</h1>
      <p className="mb-6 text-sm text-muted">BTC — ukázková data.</p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Hodnota BTC" value={fmtMoney(c.valueCzk)} accent />
        <StatCard label="Množství" value={`${fmtNumber(c.qtyBtc, 6)} BTC`} />
        <StatCard label="Nerealizovaný zisk" value={<ChangeBadge pct={gainPct} />} />
      </div>

      <Card className="mt-4">
        <CardLabel>Nákupy a prodeje</CardLabel>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-muted">
                <th className="py-2 pr-4 font-medium">Datum</th>
                <th className="py-2 pr-4 font-medium">Strana</th>
                <th className="py-2 pr-4 text-right font-medium">Množství</th>
                <th className="py-2 pr-4 text-right font-medium">Cena</th>
                <th className="py-2 pr-4 text-right font-medium">Zdroj</th>
              </tr>
            </thead>
            <tbody>
              {c.trades.map((t, i) => (
                <tr key={i} className="border-b border-border/60">
                  <td className="py-2 pr-4">{fmtDate(t.date)}</td>
                  <td className="py-2 pr-4">{t.side}</td>
                  <td className="py-2 pr-4 text-right tnum">{fmtNumber(t.qty, 6)}</td>
                  <td className="py-2 pr-4 text-right tnum">{fmtNumber(t.price)} CZK</td>
                  <td className="py-2 pr-4 text-right text-muted">{t.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
