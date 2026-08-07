import { createClient } from "@/lib/supabase/server";
import { valuePortfolio } from "@/lib/valuation";
import { isSupabaseConfigured } from "@/lib/config";
import { PageHeader } from "@/components/PageHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { Card } from "@/components/ui/Card";
import { PositionsTable, type PositionRow } from "@/components/PositionsTable";
import { toRows } from "@/lib/rows";

export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  if (!isSupabaseConfigured()) {
    return (
      <>
        <PageHeader title="Portfolio" />
        <SetupNotice />
      </>
    );
  }

  const supabase = await createClient();
  const { positions } = await valuePortfolio(supabase);
  const rows: PositionRow[] = toRows(positions);

  return (
    <>
      <PageHeader
        title="Portfolio"
        subtitle="Všechny pozice napříč zdroji. Klikni na řádek pro jednotlivé nákupy."
      />
      <Card>
        <PositionsTable rows={rows} />
      </Card>
    </>
  );
}
