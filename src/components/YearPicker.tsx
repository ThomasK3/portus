"use client";

import { useRouter } from "next/navigation";

// Year dropdown that navigates to a base path with ?y=YYYY.
export function YearPicker({
  years,
  selected,
  basePath = "/tax",
}: {
  years: number[];
  selected: number;
  basePath?: string;
}) {
  const router = useRouter();
  return (
    <select
      value={selected}
      onChange={(e) => router.push(`${basePath}?y=${e.target.value}`)}
      className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm text-fg"
      aria-label="Vyber rok"
    >
      {years.map((y) => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </select>
  );
}
