"use client";

import { useRouter } from "next/navigation";

// Month dropdown that navigates to ?m=YYYY-MM. Labels are Czech "Měsíc rok".
export function MonthPicker({ months, selected }: { months: string[]; selected: string }) {
  const router = useRouter();

  const label = (m: string) => {
    const s = new Intl.DateTimeFormat("cs-CZ", { month: "long", year: "numeric" }).format(
      new Date(`${m}-01T12:00:00`),
    );
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  return (
    <select
      value={selected}
      onChange={(e) => router.push(`/report?m=${e.target.value}`)}
      className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm text-fg"
      aria-label="Vyber měsíc"
    >
      {months.map((m) => (
        <option key={m} value={m}>
          {label(m)}
        </option>
      ))}
    </select>
  );
}
