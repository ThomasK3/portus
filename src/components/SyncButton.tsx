"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function SyncButton({
  endpoint,
  label,
}: {
  endpoint: string;
  label: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "running" | "ok" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    setState("running");
    setMessage(null);
    try {
      const res = await fetch(endpoint, { method: "POST" });
      const text = await res.text();
      let json: { ok?: boolean; error?: string } = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        // non-JSON body (e.g. a crash page) — fall back to the raw text/status
      }
      if (!res.ok || json.ok === false) {
        setState("error");
        setMessage(json.error ?? (text ? text.slice(0, 140) : `HTTP ${res.status}`));
        return;
      }
      setState("ok");
      setMessage("Hotovo");
      router.refresh();
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={run}
        disabled={state === "running"}
        className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {state === "running" ? "Synchronizuji…" : label}
      </button>
      {message && (
        <span
          className="text-sm"
          style={{ color: state === "error" ? "var(--color-down)" : "var(--color-muted)" }}
        >
          {message}
        </span>
      )}
    </div>
  );
}
