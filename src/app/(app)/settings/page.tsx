import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { SyncButton } from "@/components/SyncButton";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

// Report only whether a key is present — never the value (spec §8).
function keyStatus(present: boolean) {
  return present ? (
    <span style={{ color: "var(--color-up)" }}>nastaveno</span>
  ) : (
    <span className="text-muted">chybí</span>
  );
}

export default async function SettingsPage() {
  const keys = {
    t212: Boolean(process.env.T212_API_KEY),
    coinmate: Boolean(process.env.COINMATE_PRIVATE_KEY),
    fmp: Boolean(process.env.FMP_API_KEY),
    cron: Boolean(process.env.CRON_SECRET),
  };

  let syncRows: { source: string; last_synced_at: string | null; last_error: string | null }[] = [];
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase.from("sync_state").select("*");
    syncRows = data ?? [];
  }

  return (
    <>
      <PageHeader title="Nastavení" subtitle="Stav klíčů a ruční synchronizace." />

      {!isSupabaseConfigured() && (
        <div className="mb-4">
          <SetupNotice />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardLabel>API klíče (status)</CardLabel>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex justify-between">
              <span>Trading 212</span>
              {keyStatus(keys.t212)}
            </li>
            <li className="flex justify-between">
              <span>Coinmate</span>
              {keyStatus(keys.coinmate)}
            </li>
            <li className="flex justify-between">
              <span>Financial Modeling Prep</span>
              {keyStatus(keys.fmp)}
            </li>
            <li className="flex justify-between">
              <span>Cron secret</span>
              {keyStatus(keys.cron)}
            </li>
          </ul>
          <p className="mt-4 text-xs text-muted">
            Klíče žijí jen v env proměnných na serveru. Hodnoty se nikdy nezobrazují.
          </p>
        </Card>

        <Card>
          <CardLabel>Ruční synchronizace</CardLabel>
          <div className="mt-4 space-y-4">
            <div>
              <div className="mb-2 text-sm">Trading 212</div>
              <SyncButton endpoint="/api/sync/t212" label="Synchronizovat T212" />
            </div>
            <div className="border-t border-border pt-4">
              <div className="mb-2 text-sm">Coinmate (BTC)</div>
              <SyncButton endpoint="/api/sync/coinmate" label="Synchronizovat Coinmate" />
            </div>
            <div className="border-t border-border pt-4">
              <div className="mb-2 text-sm">Spot ceny kovů (Yahoo)</div>
              <SyncButton endpoint="/api/cron/metals" label="Načíst spot kovů" />
            </div>
            <div className="border-t border-border pt-4">
              <div className="mb-1 text-sm">Historie hodnoty (Yahoo)</div>
              <p className="mb-2 text-xs text-muted">
                Zrekonstruuje historický graf z cen akcií. Pár minut, USD pozice.
              </p>
              <SyncButton endpoint="/api/backfill/history" label="Dopočítat historii" />
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardLabel>Stav synchronizace</CardLabel>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted">
                  <th className="py-2 pr-4 font-medium">Zdroj</th>
                  <th className="py-2 pr-4 font-medium">Poslední sync</th>
                  <th className="py-2 pr-4 font-medium">Chyba</th>
                </tr>
              </thead>
              <tbody>
                {syncRows.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-4 text-center text-muted">
                      Zatím žádná synchronizace.
                    </td>
                  </tr>
                )}
                {syncRows.map((r) => (
                  <tr key={r.source} className="border-b border-border/60">
                    <td className="py-2 pr-4">{r.source}</td>
                    <td className="py-2 pr-4">
                      {r.last_synced_at ? fmtDate(r.last_synced_at) : "—"}
                    </td>
                    <td className="py-2 pr-4" style={{ color: r.last_error ? "var(--color-down)" : undefined }}>
                      {r.last_error ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
