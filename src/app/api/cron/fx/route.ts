import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchCnbRates } from "@/lib/cnb";
import { isAuthorizedCron } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

// Daily ČNB FX rates → fx_rates. Stores USD, EUR, GBP (extend as needed).
const CURRENCIES = ["USD", "EUR", "GBP"];

export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const { date, rates } = await fetchCnbRates();
    const rows = CURRENCIES.filter((c) => rates.has(c)).map((base) => ({
      date,
      base,
      quote: "CZK",
      rate: rates.get(base)!,
    }));

    const supabase = createAdminClient();
    const { error } = await supabase.from("fx_rates").upsert(rows, {
      onConflict: "date,base,quote",
    });
    if (error) throw error;

    return NextResponse.json({ ok: true, date, stored: rows.length });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
