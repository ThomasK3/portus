"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addAnnotation(formData: FormData) {
  const supabase = await createClient();
  const start_date = String(formData.get("start_date"));
  const note = String(formData.get("note") || "").trim();
  const endRaw = String(formData.get("end_date") || "");
  if (!start_date || !note) return;

  await supabase.from("chart_annotations").insert({
    start_date,
    end_date: endRaw || null,
    note,
  });
  revalidatePath("/");
}

export async function deleteAnnotation(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  if (!id) return;
  await supabase.from("chart_annotations").delete().eq("id", id);
  revalidatePath("/");
}
