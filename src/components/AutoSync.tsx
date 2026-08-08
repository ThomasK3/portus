"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

// On-open opportunistic refresh: when data is stale (> 60 min), fire the fast
// light syncs (prices/positions/cash, BTC, metal spot) in the background and
// refresh. Skips the slow T212 order history — that's for the daily cron. Guarded
// by sessionStorage so it runs at most every 30 min per session.
export function AutoSync({ lastSyncedAt }: { lastSyncedAt: string | null }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const KEY = "portus-last-autosync";
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 30 * 60 * 1000) return;
    const staleMinutes = lastSyncedAt
      ? (Date.now() - new Date(lastSyncedAt).getTime()) / 60000
      : null;
    if (staleMinutes !== null && staleMinutes < 60) return;
    sessionStorage.setItem(KEY, String(Date.now()));

    async function run() {
      setRunning(true);
      await Promise.allSettled([
        fetch("/api/sync/t212?mode=light", { method: "POST" }),
        fetch("/api/sync/coinmate", { method: "POST" }),
        fetch("/api/cron/metals", { method: "POST" }),
      ]);
      setRunning(false);
      router.refresh();
    }
    run();
  }, [lastSyncedAt, router]);

  if (!running) return null;
  return (
    <span className="flex items-center gap-2 text-xs text-muted">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
      Aktualizuji data…
    </span>
  );
}
