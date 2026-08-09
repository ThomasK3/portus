"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { setConnectionCreds, deleteConnection, type Provider } from "@/lib/connections";

async function current() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function saveT212(formData: FormData) {
  const { supabase, user } = await current();
  if (!user) return;
  const apiKey = String(formData.get("apiKey") || "").trim();
  const apiSecret = String(formData.get("apiSecret") || "").trim();
  if (!apiKey || !apiSecret) return;
  const creds: Record<string, string> = { apiKey, apiSecret };
  const base = String(formData.get("base") || "").trim();
  if (base) creds.base = base;
  await setConnectionCreds(supabase, user.id, "t212", creds);
  revalidatePath("/settings");
}

export async function saveCoinmate(formData: FormData) {
  const { supabase, user } = await current();
  if (!user) return;
  const clientId = String(formData.get("clientId") || "").trim();
  const publicKey = String(formData.get("publicKey") || "").trim();
  const privateKey = String(formData.get("privateKey") || "").trim();
  if (!clientId || !publicKey || !privateKey) return;
  await setConnectionCreds(supabase, user.id, "coinmate", { clientId, publicKey, privateKey });
  revalidatePath("/settings");
}

export async function disconnect(formData: FormData) {
  const { supabase, user } = await current();
  if (!user) return;
  const provider = String(formData.get("provider")) as Provider;
  await deleteConnection(supabase, user.id, provider);
  revalidatePath("/settings");
}
