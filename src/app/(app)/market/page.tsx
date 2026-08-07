import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardLabel } from "@/components/ui/Card";
import { fmp_ } from "@/lib/fmp";

export const dynamic = "force-dynamic";

// Basic market explorer (spec §6/§9 Fáze 2). Search + S&P 500 list. Filters
// (sector, market cap, country, type) and richer lists are follow-up work.
export default async function MarketPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const hasKey = Boolean(process.env.FMP_API_KEY);

  let rows: { symbol: string; name: string; extra?: string }[] = [];
  let error: string | null = null;

  if (hasKey) {
    try {
      if (q) {
        const results = await fmp_.search(q, 25);
        rows = results.map((r) => ({
          symbol: r.symbol,
          name: r.name,
          extra: r.exchangeShortName,
        }));
      } else {
        const sp = await fmp_.sp500();
        rows = sp.slice(0, 30).map((c) => ({
          symbol: c.symbol,
          name: c.name,
          extra: c.sector,
        }));
      }
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
  }

  return (
    <>
      <PageHeader
        title="Market"
        subtitle="Hledej firmy a ETF, prohlížej data z Financial Modeling Prep."
      />

      {!hasKey ? (
        <Card>
          <p className="text-sm text-muted">
            FMP klíč není nastaven. Doplň <code>FMP_API_KEY</code> do{" "}
            <code>.env.local</code> pro market data.
          </p>
        </Card>
      ) : (
        <>
          <form method="get" className="mb-4 flex gap-2">
            <input
              name="q"
              defaultValue={q ?? ""}
              placeholder="Hledej ticker nebo název (AAPL, VWCE…)"
              className="flex-1 rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white"
            >
              Hledat
            </button>
          </form>

          <Card>
            <CardLabel>{q ? `Výsledky pro „${q}"` : "S&P 500 (prvních 30)"}</CardLabel>
            {error && (
              <p className="mt-3 text-sm" style={{ color: "var(--color-down)" }}>
                {error}
              </p>
            )}
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase text-muted">
                    <th className="py-2 pr-4 font-medium">Symbol</th>
                    <th className="py-2 pr-4 font-medium">Název</th>
                    <th className="py-2 pr-4 font-medium">Sektor / Burza</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.symbol} className="border-b border-border/60 hover:bg-card-hover">
                      <td className="py-2 pr-4 font-medium">
                        <Link href={`/market/${r.symbol}`} className="hover:underline">
                          {r.symbol}
                        </Link>
                      </td>
                      <td className="py-2 pr-4">{r.name}</td>
                      <td className="py-2 pr-4 text-muted">{r.extra ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
