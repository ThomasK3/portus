import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { loadStatementData } from "@/lib/statement-data";
import {
  buildStatement,
  isStatementClass,
  parsePeriod,
  statementFilename,
  statementToCsv,
} from "@/lib/statement";

export const dynamic = "force-dynamic";

// GET /api/export/<class>?m=now|YYYY-MM → CSV statement for one asset class.
// Session-gated by the proxy; data is read with the user-scoped client (RLS).
export async function GET(request: NextRequest, { params }: { params: Promise<{ cls: string }> }) {
  const { cls } = await params;
  const period = parsePeriod(request.nextUrl.searchParams.get("m"));
  if (!isStatementClass(cls) || !period) {
    return NextResponse.json({ error: "Neplatná třída nebo období." }, { status: 400 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase není nakonfigurováno." }, { status: 503 });
  }

  const supabase = await createClient();
  const statement = buildStatement(cls, period, await loadStatementData(supabase));

  return new NextResponse(statementToCsv(statement), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${statementFilename(statement)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
