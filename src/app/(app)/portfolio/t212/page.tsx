import { createClient } from "@/lib/supabase/server";
import { valuePortfolio } from "@/lib/valuation";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { PositionsTable } from "@/components/PositionsTable";
import { toRows } from "@/lib/rows";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function T212Page() {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Trading 212" iconSymbol="T2" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const [{ positions }, { data: sync }] = await Promise.all([
    valuePortfolio(supabase),
    supabase.from("sync_state").select("*").eq("source", "t212").maybeSingle(),
  ]);

  const rows = toRows(positions.filter((p) => p.assetClass !== "crypto"));

  return (
    <>
      <PageHeader
        title="Trading 212"
        subtitle="Akcie a ETF. Data se plní přes read-only sync do DB."
        iconSymbol="T2"
      />

      <Card className="mb-4">
        <CardLabel>Stav synchronizace</CardLabel>
        <div className="mt-2 text-sm">
          {sync?.last_synced_at ? (
            <span className="text-muted">
              Poslední sync: {fmtDate(sync.last_synced_at)}
            </span>
          ) : (
            <span className="text-muted">Zatím nesynchronizováno — spusť v Nastavení.</span>
          )}
          {sync?.last_error && (
            <div className="mt-1 text-[var(--color-down)]">Chyba: {sync.last_error}</div>
          )}
        </div>
      </Card>

      <Card>
        <PositionsTable rows={rows} />
      </Card>
    </>
  );
}
