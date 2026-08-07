"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addLoan(formData: FormData) {
  const supabase = await createClient();
  const project_name = String(formData.get("project_name") || "").trim();
  const principal = Number(formData.get("principal"));
  const interest_rate = Number(formData.get("interest_rate"));
  const invested_at = String(formData.get("invested_at"));
  if (!project_name || !principal || !invested_at) return;

  await supabase.from("fingood_loans").insert({
    project_name,
    borrower: String(formData.get("borrower") || "") || null,
    principal,
    interest_rate,
    invested_at,
    maturity_date: String(formData.get("maturity_date") || "") || null,
    collateral_type: String(formData.get("collateral_type") || "") || null,
    status: String(formData.get("status") || "active"),
  });
  revalidatePath("/fingood");
  revalidatePath("/");
}

export async function addPayment(formData: FormData) {
  const supabase = await createClient();
  const loan_id = String(formData.get("loan_id"));
  const paid_at = String(formData.get("paid_at"));
  if (!loan_id || !paid_at) return;

  await supabase.from("fingood_payments").insert({
    loan_id,
    paid_at,
    principal_amount: Number(formData.get("principal_amount") || 0),
    interest_amount: Number(formData.get("interest_amount") || 0),
  });
  revalidatePath("/fingood");
  revalidatePath("/");
}
