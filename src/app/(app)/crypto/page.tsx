import { createClient } from "@/lib/supabase/server";
import { valuePortfolio } from "@/lib/valuation";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { ExportMenu } from "@/components/ExportMenu";
import { exportPeriods } from "@/lib/statement";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { ManualTradeForm } from "@/components/forms/ManualTradeForm";
import { CryptoChart } from "@/components/charts/CryptoChart";
import { tradeCostAt } from "@/lib/costline";
import { fmtMoney, fmtNumber, fmtDate } from "@/lib/format";
import type { Trade } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function CryptoPage() {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Krypto" iconSymbol="BTC" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const [{ positions }, { data: trades }, { data: snapshots }] = await Promise.all([
    valuePortfolio(supabase),
    supabase
      .from("trades")
      .select("*")
      .eq("asset_class", "crypto")
      .order("executed_at", { ascending: false }),
    supabase
      .from("portfolio_snapshots")
      .select("taken_at, crypto_value_czk")
      .order("taken_at", { ascending: true }),
  ]);

  const btc = positions.find((p) => p.symbol === "BTC");
  const cryptoTrades = (trades ?? []) as Trade[];

  // Value history + cumulative purchase cost + implied BTC price (value ÷ held qty).
  const qtyAt = (d: string) =>
    cryptoTrades.reduce(
      (s, t) => (t.executed_at.slice(0, 10) <= d ? s + (t.side === "buy" ? t.quantity : -t.quantity) : s),
      0,
    );
  const rawCrypto = (snapshots ?? []).map((s) => {
    const d = s.taken_at as string;
    const value = Number(s.crypto_value_czk);
    const q = qtyAt(d);
    return {
      date: d,
      value,
      cost: Math.max(0, Math.round(tradeCostAt(cryptoTrades, d))),
      price: q > 1e-9 ? Math.round(value / q) : undefined,
    };
  });
  const firstNonZero = rawCrypto.findIndex((p) => p.value > 0);
  const cryptoHistory = firstNonZero >= 0 ? rawCrypto.slice(firstNonZero) : [];
  const buyMarkers = cryptoTrades
    .filter((t) => t.side === "buy")
    .map((t) => ({ date: t.executed_at.slice(0, 10), price: t.price }));

  return (
    <>
      <PageHeader
        title="Krypto"
        subtitle="BTC — sync z Coinmate (Fáze 1) + ruční zadání."
        iconSymbol="BTC"
        actions={<ExportMenu cls="crypto" periods={exportPeriods([...cryptoHistory.map((p) => p.date), ...cryptoTrades.map((t) => t.executed_at)])} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Hodnota BTC"
          value={btc?.marketValueCzk != null ? fmtMoney(btc.marketValueCzk) : "—"}
          accent
          sensitive
        />
        <StatCard
          label="Množství"
          value={btc ? `${fmtNumber(btc.openQuantity, 6)} BTC` : "0 BTC"}
        />
        <StatCard
          label="Nerealizovaný zisk"
          value={<ChangeBadge pct={btc?.unrealizedPctLocal ?? null} />}
        />
      </div>

      <Card className="mt-4">
        <CardLabel>Vývoj hodnoty</CardLabel>
        <div className="mt-3">
          <CryptoChart
            data={cryptoHistory}
            buyMarkers={buyMarkers}
            currentValue={btc?.marketValueCzk ?? undefined}
            currentPrice={btc?.currentPrice ?? undefined}
          />
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardLabel>Nákupy a prodeje</CardLabel>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted">
                  <th className="py-2 pr-4 font-medium">Datum</th>
                  <th className="py-2 pr-4 font-medium">Strana</th>
                  <th className="py-2 pr-4 text-right font-medium">Množství</th>
                  <th className="py-2 pr-4 text-right font-medium">Cena / 1 BTC</th>
                  <th className="py-2 pr-4 text-right font-medium">Celkem</th>
                  <th className="py-2 pr-4 text-right font-medium">Zdroj</th>
                </tr>
              </thead>
              <tbody>
                {cryptoTrades.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-muted">
                      Zatím žádné obchody.
                    </td>
                  </tr>
                )}
                {cryptoTrades.map((t) => (
                  <tr key={t.id} className="border-b border-border/60">
                    <td className="py-2 pr-4">{fmtDate(t.executed_at)}</td>
                    <td className="py-2 pr-4">{t.side === "buy" ? "Nákup" : "Prodej"}</td>
                    <td className="py-2 pr-4 text-right tnum">{fmtNumber(t.quantity, 6)}</td>
                    <td className="py-2 pr-4 text-right tnum">
                      {fmtNumber(t.price)} {t.currency}
                    </td>
                    <td className="sensitive py-2 pr-4 text-right tnum">
                      {fmtNumber(t.quantity * t.price + (t.side === "buy" ? t.fee : -t.fee))} {t.currency}
                    </td>
                    <td className="py-2 pr-4 text-right text-muted">{t.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardLabel>Ruční zadání obchodu</CardLabel>
          <p className="mb-4 mt-1 text-sm text-muted">
            Fallback pro nákupy mimo Coinmate nebo když API selže.
          </p>
          <ManualTradeForm />
        </Card>
      </div>
    </>
  );
}
