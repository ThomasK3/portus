import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { ExportMenu } from "@/components/ExportMenu";
import { exportPeriods } from "@/lib/statement";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { RealEstateCard } from "./RealEstateCard";
import { addRealEstate } from "./actions";
import { Input, Label } from "@/components/forms/Field";
import { AssetValueChart } from "@/components/charts/AssetValueChart";
import { fmtMoney } from "@/lib/format";
import type { RealEstate } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function RealEstatePage() {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Nemovitosti" iconSymbol="RE" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const [{ data }, { data: snapshots }] = await Promise.all([
    supabase.from("real_estate").select("*").order("created_at", { ascending: false }),
    supabase.from("portfolio_snapshots").select("taken_at, real_estate_value_czk").order("taken_at", { ascending: true }),
  ]);

  const items = (data ?? []) as RealEstate[];
  const total = items.reduce((s, r) => s + Number(r.value_czk), 0);

  const rawHistory = (snapshots ?? []).map((s) => ({
    date: s.taken_at as string,
    value: Number(s.real_estate_value_czk),
  }));
  const firstNonZeroRe = rawHistory.findIndex((p) => p.value > 0);
  const history = firstNonZeroRe >= 0 ? rawHistory.slice(firstNonZeroRe) : [];

  return (
    <>
      <PageHeader
        title="Nemovitosti"
        subtitle="Hodnota investic do nemovitostí — započítává se do celkového portfolia."
        iconSymbol="RE"
        actions={<ExportMenu cls="realEstate" periods={exportPeriods([...history.map((p) => p.date), ...items.map((r) => r.invested_at ?? r.created_at)])} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard label="Hodnota nemovitostí" value={fmtMoney(total)} accent sensitive />
        <StatCard label="Počet položek" value={String(items.length)} />
      </div>

      {history.length >= 1 && (
        <Card className="mt-4">
          <CardLabel>Vývoj hodnoty</CardLabel>
          <div className="mt-3">
            <AssetValueChart data={history} color="#EC4899" currentValue={total} />
          </div>
        </Card>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {items.length === 0 && (
            <Card>
              <p className="text-sm text-muted">Zatím žádná nemovitost. Přidej hodnotu vpravo.</p>
            </Card>
          )}
          {items.map((item) => (
            <RealEstateCard key={item.id} item={item} />
          ))}
        </div>

        <Card>
          <CardLabel>Přidat nemovitost</CardLabel>
          <form action={addRealEstate} className="mt-4 grid grid-cols-1 gap-3">
            <div>
              <Label>Název (volitelné)</Label>
              <Input type="text" name="name" placeholder="Byt Praha" />
            </div>
            <div>
              <Label>Hodnota (CZK)</Label>
              <Input type="number" name="value_czk" step="1" required />
            </div>
            <div>
              <Label>Datum investice</Label>
              <Input type="date" name="invested_at" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Měsíční příjem (CZK)</Label>
                <Input type="number" name="monthly_income_czk" step="1" placeholder="nájem" />
              </div>
              <div>
                <Label>Měsíční výdaje (orient.)</Label>
                <Input type="number" name="monthly_expenses_czk" step="1" placeholder="volitelné" />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white"
            >
              Přidat
            </button>
          </form>
        </Card>
      </div>
    </>
  );
}
