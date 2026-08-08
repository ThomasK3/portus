import { type ReactNode } from "react";
import { Card, CardLabel } from "./Card";

export function StatCard({
  label,
  value,
  sub,
  accent = false,
  sensitive = false,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: boolean;
  sensitive?: boolean;
}) {
  return (
    <Card className={accent ? "bg-gradient-to-br from-card to-[#17171c]" : ""}>
      <CardLabel>{label}</CardLabel>
      <div
        className={`tnum mt-2 font-semibold ${accent ? "text-3xl" : "text-xl"} ${
          sensitive ? "sensitive" : ""
        }`}
      >
        {value}
      </div>
      {sub && <div className="mt-1 text-sm text-muted">{sub}</div>}
    </Card>
  );
}
