import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { PrintButton } from "@/components/PrintButton";
import { AutoPrint } from "@/components/AutoPrint";
import { ExportMenu } from "@/components/ExportMenu";
import { loadStatementData } from "@/lib/statement-data";
import {
  buildStatement,
  isStatementClass,
  parsePeriod,
  statementFilename,
  statementPeriods,
  type Cell,
  type StatementColumn,
} from "@/lib/statement";
import { fmtMoney, fmtNumber, fmtPct, fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

function fmtCell(value: Cell, col: Pick<StatementColumn, "kind" | "digits">): string {
  if (value === null || value === "") return "—";
  if (typeof value === "number") {
    if (col.kind === "money") return fmtMoney(value);
    if (col.kind === "pct") return fmtPct(value);
    return fmtNumber(value, col.digits ?? 2);
  }
  return col.kind === "date" ? fmtDate(value) : value;
}

const isNumeric = (kind: StatementColumn["kind"]) => kind === "money" || kind === "number" || kind === "pct";

// Printable statement ("výpis") for one asset class and period — the PDF export.
// Opened with ?print=1 it triggers the print dialog straight away.
export default async function ExportPage({
  params,
  searchParams,
}: {
  params: Promise<{ cls: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { cls } = await params;
  const { m, print } = await searchParams;
  const period = parsePeriod(m);
  if (!isStatementClass(cls) || !period) notFound();

  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Výpis" />
        <SetupNotice />
      </>
    );
  }

  const data = await loadStatementData(await createClient());
  const s = buildStatement(cls, period, data);
  const title = statementFilename(s);

  return (
    <>
      {print === "1" && <AutoPrint documentTitle={title} />}
      <PageHeader
        title={`Výpis – ${s.classLabel}`}
        subtitle={`${s.periodLabel} · ke dni ${fmtDate(s.asOf)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu cls={cls} periods={statementPeriods(cls, data)} selected={period} navigate />
            <PrintButton documentTitle={title} />
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {s.stats.map((st) => (
          <StatCard
            key={st.label}
            label={st.label}
            value={fmtCell(st.value, { kind: st.kind, digits: 0 })}
            sensitive={st.kind === "money"}
          />
        ))}
      </div>

      {s.sections.map((sec) => (
        <Card key={sec.title} className="mt-4">
          <CardLabel>{sec.title}</CardLabel>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted">
                  {sec.columns.map((c) => (
                    <th
                      key={c.label}
                      className={`py-2 pr-4 font-medium ${isNumeric(c.kind) ? "text-right" : ""}`}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sec.rows.length === 0 && (
                  <tr>
                    <td colSpan={sec.columns.length} className="py-6 text-center text-muted">
                      Žádné záznamy.
                    </td>
                  </tr>
                )}
                {sec.rows.map((row, i) => (
                  <tr key={i} className="border-b border-border/60">
                    {row.map((v, j) => {
                      const col = sec.columns[j];
                      return (
                        <td
                          key={j}
                          className={`py-2 pr-4 ${isNumeric(col.kind) ? "tnum text-right" : ""} ${
                            col.kind === "money" ? "sensitive" : ""
                          }`}
                        >
                          {fmtCell(v, col)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sec.note && <p className="mt-3 text-xs text-muted">{sec.note}</p>}
        </Card>
      ))}

      {s.notes.length > 0 && (
        <div className="mt-4 space-y-1 text-xs text-muted">
          {s.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      )}
    </>
  );
}
