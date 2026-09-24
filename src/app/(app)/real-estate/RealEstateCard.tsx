"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Input, Label } from "@/components/forms/Field";
import { updateRealEstate, deleteRealEstate } from "./actions";
import { fmtMoney, fmtDate } from "@/lib/format";
import type { RealEstate } from "@/lib/types";

export function RealEstateCard({ item }: { item: RealEstate }) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <Card>
        <form
          action={updateRealEstate}
          onSubmit={() => setEditing(false)}
          className="grid grid-cols-2 gap-3"
        >
          <input type="hidden" name="id" value={item.id} />
          <div>
            <Label>Název</Label>
            <Input type="text" name="name" defaultValue={item.name ?? ""} placeholder="Byt Praha" />
          </div>
          <div>
            <Label>Hodnota (CZK)</Label>
            <Input type="number" name="value_czk" step="1" defaultValue={item.value_czk} required />
          </div>
          <div className="col-span-2">
            <Label>Datum investice</Label>
            <Input type="date" name="invested_at" defaultValue={item.invested_at?.slice(0, 10) ?? ""} />
          </div>
          <div>
            <Label>Měsíční příjem (CZK)</Label>
            <Input
              type="number"
              name="monthly_income_czk"
              step="1"
              defaultValue={item.monthly_income_czk || ""}
              placeholder="nájem"
            />
          </div>
          <div>
            <Label>Měsíční výdaje (CZK, orient.)</Label>
            <Input
              type="number"
              name="monthly_expenses_czk"
              step="1"
              defaultValue={item.monthly_expenses_czk || ""}
              placeholder="volitelné"
            />
          </div>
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
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-medium">{item.name || "Nemovitost"}</div>
          <div className="tnum mt-0.5 text-lg font-semibold sensitive">{fmtMoney(item.value_czk)}</div>
          {item.monthly_income_czk > 0 && (
            <div className="mt-0.5 text-xs text-muted">
              <span className="sensitive">
                {fmtMoney(item.monthly_income_czk - item.monthly_expenses_czk)}
              </span>{" "}
              čistě / měsíc
            </div>
          )}
          {item.invested_at && (
            <div className="mt-0.5 text-xs text-muted">od {fmtDate(item.invested_at)}</div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditing(true)}
            className="rounded px-2 py-1 text-xs text-muted hover:text-fg"
            aria-label="Upravit nemovitost"
          >
            Upravit
          </button>
          <form action={deleteRealEstate}>
            <input type="hidden" name="id" value={item.id} />
            <button
              type="submit"
              className="rounded px-2 py-1 text-xs text-muted hover:text-[var(--color-down)]"
              aria-label="Smazat nemovitost"
            >
              ✕
            </button>
          </form>
        </div>
      </div>
    </Card>
  );
}
