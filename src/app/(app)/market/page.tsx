import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardLabel } from "@/components/ui/Card";
import { AssetIcon } from "@/components/AssetIcon";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { fmp_, fmpLogo, isFmpConfigured } from "@/lib/fmp";
import { getTopMegacaps } from "@/lib/fmp-dashboard";
import { fmtCompact, fmtNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

interface Row {
  symbol: string;
  name: string;
  meta?: string; // exchange or sector
  price?: number;
  changePct?: number;
  marketCap?: number;
}

export default async function MarketPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { q = "" } = await searchParams;

  if (!isFmpConfigured()) {
    return (
      <>
        <PageHeader title="Market" subtitle="Hledej firmy a ETF." />
        <Card>
          <p className="text-sm text-muted">
            FMP klíč není nastaven. Doplň <code>FMP_API_KEY</code> do <code>.env.local</code>.
          </p>
        </Card>
      </>
    );
  }

  let rows: Row[] = [];
  let error: string | null = null;
  const heading = q ? `Výsledky pro „${q}"` : "Největší US firmy";

  try {
    if (q) {
      const results = await fmp_.search(q, 30);
      rows = results.map((r) => ({ symbol: r.symbol, name: r.name, meta: r.exchange }));
    } else {
      const quotes = await getTopMegacaps(20);
      rows = quotes.map((qt) => ({
        symbol: qt.symbol,
        name: qt.name,
        price: qt.price,
        changePct: qt.changePercentage,
        marketCap: qt.marketCap,
      }));
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <>
      <PageHeader title="Market" subtitle="Hledej firmy a ETF, prohlížej detail." />

      <form method="get" className="mb-3 flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Hledej ticker nebo název (AAPL, VWCE…)"
          className="flex-1 rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white">
          Hledat
        </button>
        {q && (
          <Link href="/market" className="px-2 py-2 text-sm text-muted hover:text-fg">
            Zrušit
          </Link>
        )}
      </form>

      <p className="mb-4 text-xs text-muted">
        Filtry podle sektoru/market capu vyžadují placený FMP tier (screener). Zatím
        vyhledávání a přehled největších firem.
      </p>

      <Card>
        <CardLabel>{heading}</CardLabel>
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
                <th className="py-2 pr-4 text-right font-medium">Cena</th>
                <th className="py-2 pr-4 text-right font-medium">Změna</th>
                <th className="py-2 pr-4 text-right font-medium">Market cap</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && !error && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-muted">
                    Žádné výsledky.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.symbol} className="border-b border-border/60 hover:bg-card-hover">
                  <td className="py-2 pr-4">
                    <Link
                      href={`/market/${r.symbol}`}
                      className="flex items-center gap-2 font-medium hover:underline"
                    >
                      <AssetIcon symbol={r.symbol} src={fmpLogo(r.symbol)} size={20} />
                      {r.symbol}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">{r.name}</td>
                  <td className="py-2 pr-4 text-right tnum">
                    {r.price != null ? fmtNumber(r.price) : "—"}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {r.changePct != null ? <ChangeBadge pct={r.changePct} /> : "—"}
                  </td>
                  <td className="py-2 pr-4 text-right tnum">
                    {r.marketCap != null ? fmtCompact(r.marketCap) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
