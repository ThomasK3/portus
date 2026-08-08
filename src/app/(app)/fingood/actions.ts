"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addLoan(formData: FormData) {
  const supabase = await createClient();
  const project_name = String(formData.get("project_name") || "").trim();
  const principal = Number(formData.get("principal"));
  const interest_rate = Number(formData.get("interest_rate"));
  const invested_at = String(formData.get("invested_at"));
  const term_months = Number(formData.get("term_months"));
  if (!project_name || !principal || !invested_at) return;

  await supabase.from("fingood_loans").insert({
    project_name,
    project_id: String(formData.get("project_id") || "") || null,
    principal,
    interest_rate,
    invested_at,
    term_months: Number.isFinite(term_months) && term_months > 0 ? term_months : null,
    status: String(formData.get("status") || "active"),
  });
  revalidatePath("/fingood");
  revalidatePath("/");
}

export async function updateLoan(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const project_name = String(formData.get("project_name") || "").trim();
  const principal = Number(formData.get("principal"));
  const invested_at = String(formData.get("invested_at"));
  const term_months = Number(formData.get("term_months"));
  if (!id || !project_name || !principal || !invested_at) return;

  await supabase
    .from("fingood_loans")
    .update({
      project_name,
      project_id: String(formData.get("project_id") || "") || null,
      principal,
      interest_rate: Number(formData.get("interest_rate")),
      invested_at,
      term_months: Number.isFinite(term_months) && term_months > 0 ? term_months : null,
      status: String(formData.get("status") || "active"),
    })
    .eq("id", id);
  revalidatePath("/fingood");
  revalidatePath("/");
}

export async function deleteLoan(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  if (!id) return;
  await supabase.from("fingood_loans").delete().eq("id", id);
  revalidatePath("/fingood");
  revalidatePath("/");
}

export async function addCashflow(formData: FormData) {
  const supabase = await createClient();
  const amount = Number(formData.get("amount"));
  const occurred_at = String(formData.get("occurred_at"));
  const kind = String(formData.get("kind") || "deposit");
  if (!amount || !occurred_at) return;
  await supabase.from("fingood_cashflows").insert({
    kind: kind === "withdrawal" ? "withdrawal" : "deposit",
    amount: Math.abs(amount),
    occurred_at,
    note: String(formData.get("note") || "") || null,
  });
  revalidatePath("/fingood");
  revalidatePath("/");
}

export async function deleteCashflow(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  if (!id) return;
  await supabase.from("fingood_cashflows").delete().eq("id", id);
  revalidatePath("/fingood");
  revalidatePath("/");
}
