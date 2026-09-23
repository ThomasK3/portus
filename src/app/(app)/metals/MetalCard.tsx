"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { MetalFields } from "./MetalFields";
import { updateMetal, deleteMetal } from "./actions";
import { METAL_LABEL, METAL_COLOR } from "@/lib/metals";
import { fmtMoney, fmtNumber, fmtDate } from "@/lib/format";
import type { MetalHolding } from "@/lib/types";

export function MetalCard({
  holding,
  marketCzk,
  costCzk,
  gainPct,
}: {
  holding: MetalHolding;
  marketCzk: number;
  costCzk: number;
  gainPct: number | null;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <Card>
        <form
          action={updateMetal}
          onSubmit={() => setEditing(false)}
          className="grid grid-cols-2 gap-3"
        >
          <input type="hidden" name="id" value={holding.id} />
          <MetalFields holding={holding} />
          <div className="col-span-2 flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white"
            >
              Uložit
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg border border-border px-3 py-2 text-sm text-muted hover:text-fg"
            >
              Zrušit
            </button>
          </div>
        </form>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="inline-block h-8 w-8 shrink-0 rounded-full"
            style={{ background: METAL_COLOR[holding.metal] }}
          />
          <div>
            <div className="font-medium">
              {holding.description || METAL_LABEL[holding.metal]}
            </div>
            <div className="text-sm text-muted">
              {METAL_LABEL[holding.metal]} · {fmtNumber(holding.weight_g, 2)} g · od{" "}
              {fmtDate(holding.purchased_at)}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditing(true)}
            className="rounded px-2 py-1 text-xs text-muted hover:text-fg"
            aria-label="Upravit nákup"
          >
            Upravit
          </button>
          <form action={deleteMetal}>
            <input type="hidden" name="id" value={holding.id} />
            <button
              type="submit"
              className="rounded px-2 py-1 text-xs text-muted hover:text-[var(--color-down)]"
              aria-label="Smazat nákup"
            >
              ✕
            </button>
          </form>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Metric label="Zaplaceno" value={fmtMoney(costCzk)} />
        <Metric
          label="Cena / g"
          value={`${fmtNumber(holding.purchase_price / holding.weight_g)} ${holding.currency}`}
        />
        <Metric label="Aktuální hodnota" value={fmtMoney(marketCzk)} />
        <div>
          <div className="text-xs uppercase tracking-wide text-muted">Zisk</div>
          <div className="mt-0.5 font-medium">
            <ChangeBadge pct={gainPct} />
          </div>
        </div>
      </div>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="sensitive tnum mt-0.5 font-medium">{value}</div>
    </div>
  );
}
