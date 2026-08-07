"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// Manual crypto trade entry (fallback / non-Coinmate buys, spec §2.2).
export async function addManualCryptoTrade(formData: FormData) {
  const supabase = await createClient();

  const quantity = Number(formData.get("quantity"));
  const price = Number(formData.get("price"));
  const currency = String(formData.get("currency") || "CZK");
  const fee = Number(formData.get("fee") || 0);
  const executedAt = String(formData.get("executed_at"));
  const side = String(formData.get("side") || "buy");

  if (!quantity || !price || !executedAt) return;

  await supabase.from("trades").insert({
    source: "manual",
    external_id: `manual-${crypto.randomUUID()}`,
    symbol: "BTC",
    asset_class: "crypto",
    side,
    quantity,
    price,
    currency,
    fee,
    fx_rate_czk: currency === "CZK" ? 1 : null,
    executed_at: new Date(executedAt).toISOString(),
  });

  revalidatePath("/crypto");
  revalidatePath("/");
}
