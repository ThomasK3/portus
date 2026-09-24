import Link from "next/link";
import type { Alert, AlertSeverity } from "@/lib/alerts";

const COLOR: Record<AlertSeverity, string> = {
  critical: "var(--color-down)",
  warn: "#F59E0B",
  info: "var(--color-accent)",
};

const ICON: Record<AlertSeverity, string> = {
  critical: "!",
  warn: "!",
  info: "i",
};

// Dashboard alerts — one row per live condition, colored by severity. Renders
// nothing when there's nothing to flag.
export function AlertsPanel({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) return null;

  return (
    <div className="mb-4 space-y-2">
      {alerts.map((a) => {
        const color = COLOR[a.severity];
        const body = (
          <div
            className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3"
            style={{ borderLeft: `3px solid ${color}` }}
          >
            <span
              className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              style={{ background: color }}
              aria-hidden
            >
              {ICON[a.severity]}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-medium">{a.title}</div>
              {a.detail && <div className="mt-0.5 text-xs text-muted">{a.detail}</div>}
            </div>
          </div>
        );
        return a.href ? (
          <Link key={a.id} href={a.href} className="block transition-opacity hover:opacity-80">
            {body}
          </Link>
        ) : (
          <div key={a.id}>{body}</div>
        );
      })}
    </div>
  );
}
