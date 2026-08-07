import { createClient } from "@/lib/supabase/server";
import { valuePortfolio } from "@/lib/valuation";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { ManualTradeForm } from "@/components/forms/ManualTradeForm";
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
  const [{ positions }, { data: trades }] = await Promise.all([
    valuePortfolio(supabase),
    supabase
      .from("trades")
      .select("*")
      .eq("asset_class", "crypto")
      .order("executed_at", { ascending: false }),
  ]);

  const btc = positions.find((p) => p.symbol === "BTC");
  const cryptoTrades = (trades ?? []) as Trade[];

  return (
    <>
      <PageHeader
        title="Krypto"
        subtitle="BTC — sync z Coinmate (Fáze 1) + ruční zadání."
        iconSymbol="BTC"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Hodnota BTC"
          value={btc?.marketValueCzk != null ? fmtMoney(btc.marketValueCzk) : "—"}
          accent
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
                  <th className="py-2 pr-4 text-right font-medium">Cena</th>
                  <th className="py-2 pr-4 text-right font-medium">Zdroj</th>
                </tr>
              </thead>
              <tbody>
                {cryptoTrades.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-muted">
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
