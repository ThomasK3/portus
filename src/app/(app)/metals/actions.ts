"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { OZT_IN_GRAMS } from "@/lib/metals";

function weightToGrams(formData: FormData): number {
  const weight = Number(formData.get("weight"));
  const unit = String(formData.get("unit") || "g");
  return unit === "oz" ? weight * OZT_IN_GRAMS : weight;
}

function fields(formData: FormData) {
  return {
    metal: String(formData.get("metal") || "gold"),
    description: String(formData.get("description") || "") || null,
    weight_g: weightToGrams(formData),
    purchase_price: Number(formData.get("purchase_price")),
    currency: String(formData.get("currency") || "CZK"),
    purchased_at: String(formData.get("purchased_at")),
    note: String(formData.get("note") || "") || null,
  };
}

export async function addMetal(formData: FormData) {
  const supabase = await createClient();
  const data = fields(formData);
  if (!data.weight_g || !data.purchase_price || !data.purchased_at) return;
  await supabase.from("metal_holdings").insert(data);
  revalidatePath("/metals");
  revalidatePath("/");
}

export async function updateMetal(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const data = fields(formData);
  if (!id || !data.weight_g || !data.purchase_price || !data.purchased_at) return;
  await supabase.from("metal_holdings").update(data).eq("id", id);
  revalidatePath("/metals");
  revalidatePath("/");
}

export async function deleteMetal(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  if (!id) return;
  await supabase.from("metal_holdings").delete().eq("id", id);
  revalidatePath("/metals");
  revalidatePath("/");
}
