// Formatting helpers. All numbers render with tabular figures in the UI (see
// globals.css) so columns don't jitter.

export function fmtMoney(
  value: number,
  currency = "CZK",
  opts: { maximumFractionDigits?: number } = {},
): string {
  return new Intl.NumberFormat("cs-CZ", {
    style: "currency",
    currency,
    maximumFractionDigits: opts.maximumFractionDigits ?? 2,
  }).format(value);
}

export function fmtNumber(value: number, digits = 2): string {
  return new Intl.NumberFormat("cs-CZ", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function fmtPct(value: number, digits = 2): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${fmtNumber(value, digits)} %`;
}

export function fmtDate(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium" }).format(d);
}

export function fmtCompact(value: number, currency?: string): string {
  const formatted = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
  return currency ? `${formatted} ${currency}` : formatted;
}
