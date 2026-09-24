"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addRealEstate(formData: FormData) {
  const supabase = await createClient();
  const value_czk = Number(formData.get("value_czk"));
  if (!value_czk) return;
  await supabase.from("real_estate").insert({
    name: String(formData.get("name") || "") || null,
    value_czk,
    invested_at: String(formData.get("invested_at") || "") || null,
    monthly_income_czk: Number(formData.get("monthly_income_czk")) || 0,
    monthly_expenses_czk: Number(formData.get("monthly_expenses_czk")) || 0,
  });
  revalidatePath("/real-estate");
  revalidatePath("/cashflow");
  revalidatePath("/");
}

export async function updateRealEstate(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const value_czk = Number(formData.get("value_czk"));
  if (!id || !value_czk) return;
  await supabase
    .from("real_estate")
    .update({
      name: String(formData.get("name") || "") || null,
      value_czk,
      invested_at: String(formData.get("invested_at") || "") || null,
      monthly_income_czk: Number(formData.get("monthly_income_czk")) || 0,
      monthly_expenses_czk: Number(formData.get("monthly_expenses_czk")) || 0,
    })
    .eq("id", id);
  revalidatePath("/real-estate");
  revalidatePath("/cashflow");
  revalidatePath("/");
}

export async function deleteRealEstate(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  if (!id) return;
  await supabase.from("real_estate").delete().eq("id", id);
  revalidatePath("/real-estate");
  revalidatePath("/cashflow");
  revalidatePath("/");
}
