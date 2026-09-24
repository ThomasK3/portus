import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { YearPicker } from "@/components/YearPicker";
import { PrintButton } from "@/components/PrintButton";
import { buildTaxReport, availableTaxYears, type AssetTaxSummary } from "@/lib/tax";
import { fmtMoney, fmtDate } from "@/lib/format";
import type { Trade, T212DividendRow, FingoodLoan, RealEstate } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TaxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Daňový přehled" iconSymbol="DP" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const [{ data: trades }, { data: dividends }, { data: loans }, { data: realEstate }] =
    await Promise.all([
      supabase.from("trades").select("*"),
      supabase.from("t212_dividends").select("*"),
      supabase.from("fingood_loans").select("*"),
      supabase.from("real_estate").select("*"),
    ]);

  const tradesArr = (trades ?? []) as Trade[];
  const divArr = (dividends ?? []) as T212DividendRow[];
  const loansArr = (loans ?? []) as FingoodLoan[];
  const reArr = (realEstate ?? []) as RealEstate[];

  const years = availableTaxYears({
    trades: tradesArr,
    dividends: divArr,
    loans: loansArr,
    realEstate: reArr,
  });
  const { y } = await searchParams;
  const selected = y && years.includes(Number(y)) ? Number(y) : years[0];

  const report = buildTaxReport({
    year: selected,
    trades: tradesArr,
    dividends: divArr,
    loans: loansArr,
    realEstate: reArr,
  });

  const taxableBase =
    Math.max(0, report.securities.taxableGainCzk) +
    Math.max(0, report.crypto.taxableGainCzk) +
    report.dividendsCzk +
    report.fingoodInterestCzk;
  const exemptTotal = report.securities.exemptTimeGainCzk + report.crypto.exemptTimeGainCzk;

  return (
    <>
      <PageHeader
        title="Daňový přehled"
        subtitle={`Zdaňovací období ${selected} — orientační, není daňové poradenství.`}
        iconSymbol="DP"
        actions={
          <div className="flex items-center gap-2">
            <YearPicker years={years} selected={selected} />
            <PrintButton documentTitle={`Portus – daně – ${selected}`} />
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Zdanitelný základ (orient.)" value={fmtMoney(taxableBase)} accent sensitive />
        <StatCard
          label="Orientační daň 15 %"
          value={fmtMoney(taxableBase * 0.15)}
          sensitive
          sub={<span className="text-muted">bez zápočtu sražené daně</span>}
        />
        <StatCard label="Dividendy" value={fmtMoney(report.dividendsCzk)} sensitive />
        <StatCard label="Osvobozeno (test)" value={fmtMoney(exemptTotal)} sensitive />
      </div>

      <SecuritiesCard title="Cenné papíry (akcie, ETF)" s={report.securities} />
      {(report.crypto.sales.length > 0 || report.crypto.grossSaleCzk > 0) && (
        <SecuritiesCard title="Krypto" s={report.crypto} />
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardLabel>Dividendy</CardLabel>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-sm text-muted">Přijaté v roce {selected}</span>
            <span className="tnum sensitive text-lg font-semibold">{fmtMoney(report.dividendsCzk)}</span>
          </div>
          <p className="mt-3 text-xs text-muted">
            Zahraniční dividendy jsou zdanitelný příjem (§8). Daň sražená v zahraničí (např. 15 %
            v USA při W-8BEN) se zpravidla započítává přes smlouvu o zamezení dvojího zdanění —
            uváděná částka je čistá připsaná, hrubá může být vyšší.
          </p>
        </Card>

        <Card>
          <CardLabel>Fingood úroky</CardLabel>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-sm text-muted">Přijatý úrok v roce {selected}</span>
            <span className="tnum sensitive text-lg font-semibold">
              {fmtMoney(report.fingoodInterestCzk)}
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">
            Úrok z P2B půjček je zdanitelný příjem (§8), bez časového testu. Uvedeno po 9%
            poplatku Fingoodu z výnosu.
          </p>
        </Card>
      </div>

      <p className="mt-4 text-xs text-muted">
        Orientační souhrn z dat v aplikaci, <strong>ne daňové poradenství</strong>. Realizované
        zisky počítány metodou FIFO; časový test = držba přesahující 3&nbsp;roky (osvobozeno),
        hodnotový test = roční hrubé příjmy z prodeje do 100&nbsp;000&nbsp;Kč (osvobozeno). Přepočet
        na CZK používá kurz zafixovaný u každého obchodu, ne nutně kurz ČNB. Kovy a nemovitosti se
        zde nepočítají. Ztráty z prodeje mohou snižovat zdanitelné zisky z cenných papírů.
      </p>
    </>
  );
}

function SecuritiesCard({ title, s }: { title: string; s: AssetTaxSummary }) {
  return (
    <Card className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardLabel>{title}</CardLabel>
        <span
          className="rounded px-2 py-0.5 text-xs"
          style={{
            background: s.valueTestExempt ? "color-mix(in srgb, var(--color-up) 18%, transparent)" : "var(--color-border)",
            color: s.valueTestExempt ? "var(--color-up)" : "var(--color-muted)",
          }}
        >
          {s.valueTestExempt
            ? "Hodnotový test: pod 100k → osvobozeno"
            : "Hodnotový test: nad 100k"}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Metric label="Hrubé příjmy z prodeje" value={fmtMoney(s.grossSaleCzk)} />
        <Metric label="Osvobozeno časovým testem" value={fmtMoney(s.exemptTimeGainCzk)} />
        <Metric label="Zdanitelný zisk" value={fmtMoney(s.taxableGainCzk)} strong />
      </div>

      {s.sales.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="pb-2 pr-3 font-medium">Symbol</th>
                <th className="pb-2 pr-3 font-medium">Prodej</th>
                <th className="pb-2 pr-3 text-right font-medium">Množství</th>
                <th className="pb-2 pr-3 text-right font-medium">Zisk (CZK)</th>
                <th className="pb-2 font-medium">Test</th>
              </tr>
            </thead>
            <tbody>
              {s.sales.map((p, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="py-1.5 pr-3">{p.symbol}</td>
                  <td className="py-1.5 pr-3 text-muted">{fmtDate(p.sellDate)}</td>
                  <td className="tnum py-1.5 pr-3 text-right">{p.qty}</td>
                  <td
                    className="tnum sensitive py-1.5 pr-3 text-right font-medium"
                    style={{ color: p.gainCzk >= 0 ? "var(--color-up)" : "var(--color-down)" }}
                  >
                    {p.gainCzk >= 0 ? "+" : ""}
                    {fmtMoney(p.gainCzk)}
                  </td>
                  <td className="py-1.5 text-xs">
                    {p.heldOver3y ? (
                      <span style={{ color: "var(--color-up)" }}>&gt;3 roky · osvob.</span>
                    ) : (
                      <span className="text-muted">≤3 roky</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Metric({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className={`tnum sensitive mt-0.5 ${strong ? "text-lg font-semibold" : "font-medium"}`}>
        {value}
      </div>
    </div>
  );
}
