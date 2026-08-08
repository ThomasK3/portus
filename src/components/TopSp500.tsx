import Link from "next/link";
import { Card, CardLabel } from "./ui/Card";
import { ChangeBadge } from "./ui/ChangeBadge";
import { AssetIcon } from "./AssetIcon";
import { isFmpConfigured, fmpLogo } from "@/lib/fmp";
import { getTopMegacaps } from "@/lib/fmp-dashboard";
import { fmtNumber, fmtCompact } from "@/lib/format";

// Dashboard card: largest US companies by market cap (spec §6). The S&P 500 list is
// paid-tier on FMP, so we rank a curated megacap universe. Fails soft.
export async function TopSp500() {
  if (!isFmpConfigured()) {
    return (
      <Card>
        <CardLabel>Největší US firmy</CardLabel>
        <p className="mt-3 text-sm text-muted">
          Doplň <code>FMP_API_KEY</code> do <code>.env.local</code> pro tržní data.
        </p>
      </Card>
    );
  }

  let quotes: Awaited<ReturnType<typeof getTopMegacaps>> = [];
  let error: string | null = null;
  try {
    quotes = await getTopMegacaps(15);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <Card>
      <div className="flex items-center justify-between">
        <CardLabel>Největší US firmy</CardLabel>
        <Link href="/market" className="text-xs text-muted hover:text-fg">
          Market explorer →
        </Link>
      </div>
      {error && (
        <p className="mt-3 text-sm" style={{ color: "var(--color-down)" }}>
          {error}
        </p>
      )}
      <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {quotes.map((q) => (
          <Link
            key={q.symbol}
            href={`/market/${q.symbol}`}
            className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-card-hover"
          >
            <span className="flex min-w-0 items-center gap-2">
              <AssetIcon symbol={q.symbol} src={fmpLogo(q.symbol)} size={24} />
              <span className="truncate text-sm font-medium">{q.symbol}</span>
            </span>
            <span className="flex shrink-0 items-center gap-3 text-sm">
              <span className="tnum text-muted">{fmtCompact(q.marketCap)}</span>
              <span className="tnum w-16 text-right">{fmtNumber(q.price)}</span>
              <span className="w-20 text-right">
                <ChangeBadge pct={q.changePercentage} />
              </span>
            </span>
          </Link>
        ))}
      </div>
    </Card>
  );
}
