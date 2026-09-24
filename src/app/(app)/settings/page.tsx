import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { SyncButton } from "@/components/SyncButton";
import { Input, Label } from "@/components/forms/Field";
import { saveT212, saveCoinmate, disconnect } from "./connection-actions";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  let syncRows: { source: string; last_synced_at: string | null; last_error: string | null }[] = [];
  const connected = new Set<string>();
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const [{ data: sync }, { data: conns }] = await Promise.all([
      supabase.from("sync_state").select("*"),
      supabase.from("connections").select("provider"),
    ]);
    syncRows = sync ?? [];
    for (const c of conns ?? []) connected.add(c.provider as string);
  }

  return (
    <>
      <PageHeader title="Nastavení" subtitle="Připojení brokerů a synchronizace." />

      {!isSupabaseConfigured() && (
        <div className="mb-4">
          <SetupNotice />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardLabel>Připojení brokerů</CardLabel>
          <p className="mb-4 mt-1 text-xs text-muted">
            Tvoje klíče se ukládají <strong>šifrovaně</strong> v databázi pod tvým účtem — jen ty
            k nim máš přístup. Použij read-only klíče (bez práv na příkazy).
          </p>

          {/* Trading 212 */}
          <div className="border-t border-border pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium">Trading 212</span>
              <span style={{ color: connected.has("t212") ? "var(--color-up)" : "var(--color-muted)" }} className="text-xs">
                {connected.has("t212") ? "připojeno" : "nepřipojeno"}
              </span>
            </div>
            <form id="t212-connect" action={saveT212} className="grid grid-cols-1 gap-2">
              <div>
                <Label>API key (id)</Label>
                <Input type="password" name="apiKey" autoComplete="off" required />
              </div>
              <div>
                <Label>API secret</Label>
                <Input type="password" name="apiSecret" autoComplete="off" required />
              </div>
            </form>
            <div className="mt-2 flex gap-2">
              <button
                type="submit"
                form="t212-connect"
                className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white"
              >
                {connected.has("t212") ? "Aktualizovat" : "Připojit"}
              </button>
              {connected.has("t212") && <DisconnectButton provider="t212" />}
            </div>
          </div>

          {/* Coinmate */}
          <div className="mt-4 border-t border-border pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium">Coinmate (BTC)</span>
              <span style={{ color: connected.has("coinmate") ? "var(--color-up)" : "var(--color-muted)" }} className="text-xs">
                {connected.has("coinmate") ? "připojeno" : "nepřipojeno"}
              </span>
            </div>
            <form id="coinmate-connect" action={saveCoinmate} className="grid grid-cols-1 gap-2">
              <div>
                <Label>Client ID</Label>
                <Input type="password" name="clientId" autoComplete="off" required />
              </div>
              <div>
                <Label>Public key</Label>
                <Input type="password" name="publicKey" autoComplete="off" required />
              </div>
              <div>
                <Label>Private key</Label>
                <Input type="password" name="privateKey" autoComplete="off" required />
              </div>
            </form>
            <div className="mt-2 flex gap-2">
              <button
                type="submit"
                form="coinmate-connect"
                className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white"
              >
                {connected.has("coinmate") ? "Aktualizovat" : "Připojit"}
              </button>
              {connected.has("coinmate") && <DisconnectButton provider="coinmate" />}
            </div>
          </div>
        </Card>

        <Card>
          <CardLabel>Ruční synchronizace</CardLabel>
          <div className="mt-4 space-y-4">
            <div>
              <div className="mb-2 text-sm">Trading 212 (ceny, pozice, hotovost, dividendy)</div>
              <SyncButton endpoint="/api/sync/t212?mode=light" label="Synchronizovat T212" />
              <p className="mt-1 text-xs text-muted">
                Kompletní historii obchodů dopočítá denní cron (je pomalá pro ruční běh).
              </p>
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

function DisconnectButton({ provider }: { provider: string }) {
  return (
    <form action={disconnect}>
      <input type="hidden" name="provider" value={provider} />
      <button
        type="submit"
        className="rounded-lg border border-border px-3 py-2 text-sm text-muted hover:text-[var(--color-down)]"
      >
        Odpojit
      </button>
    </form>
  );
}
