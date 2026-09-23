"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/forms/Field";
import { fmtMoney, fmtDate } from "@/lib/format";
import { updateLoan, deleteLoan } from "./actions";
import type { FingoodLoan } from "@/lib/types";

export interface LoanMetricsView {
  monthsElapsed: number;
  termMonths: number;
  monthlyInterest: number;
  receivedInterest: number;
  remainingExposure: number;
  maturityDate: string | null;
  progressPct: number;
  status: string; // effective status
  autoRepaid: boolean;
}

const STATUS_LABEL: Record<string, string> = {
  active: "Aktivní",
  repaid: "Splaceno",
  delayed: "V prodlení",
  default: "Default",
};

export function LoanCard({ loan, m }: { loan: FingoodLoan; m: LoanMetricsView }) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <Card>
        <form
          action={updateLoan}
          onSubmit={() => setEditing(false)}
          className="grid grid-cols-2 gap-3"
        >
          <input type="hidden" name="id" value={loan.id} />
          <div className="col-span-2">
            <Label>Název projektu</Label>
            <Input type="text" name="project_name" defaultValue={loan.project_name} required />
          </div>
          <div className="col-span-2">
            <Label>ID projektu</Label>
            <Input type="text" name="project_id" defaultValue={loan.project_id ?? ""} />
          </div>
          <div>
            <Label>Jistina (CZK)</Label>
            <Input type="number" name="principal" step="0.01" defaultValue={loan.principal} required />
          </div>
          <div>
            <Label>Úrok % p.a. (hrubý, projektová sazba)</Label>
            <Input
              type="number"
              name="interest_rate"
              step="0.01"
              defaultValue={loan.interest_rate}
              required
            />
          </div>
          <div>
            <Label>Datum investice</Label>
            <Input
              type="date"
              name="invested_at"
              defaultValue={loan.invested_at?.slice(0, 10)}
              required
            />
          </div>
          <div>
            <Label>Splatnost (měsíců)</Label>
            <Input
              type="number"
              name="term_months"
              step="1"
              min="1"
              defaultValue={loan.term_months ?? ""}
              required
            />
          </div>
          <div className="col-span-2">
            <Label>Stav</Label>
            <Select name="status" defaultValue={loan.status}>
              <option value="active">Aktivní</option>
              <option value="repaid">Splaceno</option>
              <option value="delayed">V prodlení</option>
              <option value="default">Default</option>
            </Select>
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
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-medium">{loan.project_name}</div>
          <div className="text-sm text-muted">
            {loan.project_id ? `${loan.project_id} · ` : ""}
            {loan.interest_rate}&nbsp;% p.a. · {loan.term_months ?? "—"} měs. · od{" "}
            {fmtDate(loan.invested_at)}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="rounded bg-border/60 px-2 py-1 text-xs text-muted"
            title={m.autoRepaid ? "Automaticky splaceno po doběhnutí termínu" : undefined}
          >
            {STATUS_LABEL[m.status] ?? m.status}
            {m.autoRepaid ? " · auto" : ""}
          </span>
          <button
            onClick={() => setEditing(true)}
            className="rounded px-2 py-1 text-xs text-muted hover:text-fg"
            aria-label="Upravit půjčku"
          >
            Upravit
          </button>
          <form action={deleteLoan}>
            <input type="hidden" name="id" value={loan.id} />
            <button
              type="submit"
              className="rounded px-2 py-1 text-xs text-muted hover:text-[var(--color-down)]"
              aria-label="Smazat půjčku"
            >
              ✕
            </button>
          </form>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Metric label="Jistina" value={fmtMoney(loan.principal)} />
        <Metric label="Měsíční úrok" value={fmtMoney(m.monthlyInterest)} />
        <Metric label="Přijatý úrok" value={fmtMoney(m.receivedInterest)} />
        <Metric label="Zbývající expozice" value={fmtMoney(m.remainingExposure)} />
      </div>

      {loan.term_months ? (
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>
              {m.monthsElapsed} / {m.termMonths} měsíců
            </span>
            <span>Splatnost {m.maturityDate ? fmtDate(m.maturityDate) : "—"}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-border">
            <div
              className="h-full rounded-full"
              style={{ width: `${m.progressPct}%`, background: "var(--color-accent)" }}
            />
          </div>
        </div>
      ) : null}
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
