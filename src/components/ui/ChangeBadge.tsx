import { fmtPct } from "@/lib/format";

// Green up / red down (spec §7). Handles null (no current price, e.g. loans).
export function ChangeBadge({
  pct,
  className = "",
}: {
  pct: number | null | undefined;
  className?: string;
}) {
  if (pct === null || pct === undefined) {
    return <span className={`text-muted tnum ${className}`}>—</span>;
  }
  const up = pct >= 0;
  return (
    <span
      className={`tnum font-medium ${className}`}
      style={{ color: up ? "var(--color-up)" : "var(--color-down)" }}
    >
      {fmtPct(pct)}
    </span>
  );
}
