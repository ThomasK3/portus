import { PageHeader } from "@/components/PageHeader";
import { Card, CardLabel } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ChangeBadge } from "@/components/ui/ChangeBadge";
import { fmp_, type FmpProfile, type FmpQuote } from "@/lib/fmp";
import { fmtCompact, fmtNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

// Company / ETF detail (spec §6 /market/[symbol]). Profile + quote + description.
// News is paid-tier on FMP so it's omitted; full statements & charts are Fáze 3.
export default async function SymbolPage({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const { symbol } = await params;
  const upper = symbol.toUpperCase();

  if (!process.env.FMP_API_KEY) {
    return (
      <>
        <PageHeader title={upper} iconSymbol={upper} />
        <Card>
          <p className="text-sm text-muted">
            FMP klíč není nastaven — nelze načíst data pro {upper}.
          </p>
        </Card>
      </>
    );
  }

  let profile: FmpProfile | null = null;
  let quote: FmpQuote | null = null;
  let error: string | null = null;

  try {
    const [profileRes, quoteRes] = await Promise.all([
      fmp_.profile(upper),
      fmp_.quote(upper),
    ]);
    profile = profileRes[0] ?? null;
    quote = quoteRes[0] ?? null;
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <>
      <PageHeader
        title={profile?.companyName ?? upper}
        subtitle={
          profile
            ? `${profile.exchange} · ${profile.sector || profile.industry || (profile.isEtf ? "ETF" : "")}`
            : upper
        }
        iconSymbol={upper}
        iconSrc={profile?.image}
      />

      {error && (
        <Card>
          <p className="text-sm" style={{ color: "var(--color-down)" }}>{error}</p>
        </Card>
      )}

      {quote && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Cena"
            value={`${fmtNumber(quote.price)} ${profile?.currency ?? ""}`}
            accent
            sub={<ChangeBadge pct={quote.changePercentage} />}
          />
          <StatCard label="Market cap" value={fmtCompact(quote.marketCap)} />
          <StatCard label="Objem" value={fmtCompact(quote.volume)} />
        </div>
      )}

      {profile?.description && (
        <Card className="mt-4">
          <CardLabel>O firmě</CardLabel>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {profile.description.slice(0, 600)}
            {profile.description.length > 600 ? "…" : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
            {profile.country && <span>Země: {profile.country}</span>}
            {profile.industry && <span>Odvětví: {profile.industry}</span>}
          </div>
        </Card>
      )}

      <p className="mt-6 text-xs text-muted">
        Kompletní výkazy (income / balance / cash-flow), poměrové ukazatele a cenový
        graf přibydou ve Fázi 3 (spec §9).
      </p>
    </>
  );
}
