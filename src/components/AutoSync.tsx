"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

// Refresh on open: fire the fast light syncs (prices/positions/cash + dividends,
// BTC, metal spot) in the background and refresh. A fresh open (new tab/session)
// has no marker, so it always syncs — data is current right when you return, which
// is typically just after making moves elsewhere. The short 5-min window only stops
// it re-firing while you click around within one session. The slow T212 order
// history stays on the daily cron.
export function AutoSync() {
  const router = useRouter();
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const KEY = "portus-last-autosync";
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 5 * 60 * 1000) return;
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
  }, [router]);

  if (!running) return null;
  return (
    <span className="flex items-center gap-2 text-xs text-muted">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
      Aktualizuji data…
    </span>
  );
}
