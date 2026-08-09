import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { encryptSecret, decryptSecret } from "./crypto";

export type Provider = "t212" | "coinmate";

// Per-user brokerage credentials, encrypted at rest in the `connections` table.
// Each field of the credentials object is encrypted individually.

export async function getConnectionCreds(
  client: SupabaseClient,
  userId: string,
  provider: Provider,
): Promise<Record<string, string> | null> {
  const { data } = await client
    .from("connections")
    .select("data")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();
  if (!data?.data) return null;
  const enc = data.data as Record<string, string>;
  const out: Record<string, string> = {};
  for (const k of Object.keys(enc)) out[k] = decryptSecret(enc[k]);
  return out;
}

export async function setConnectionCreds(
  client: SupabaseClient,
  userId: string,
  provider: Provider,
  creds: Record<string, string>,
): Promise<void> {
  const enc: Record<string, string> = {};
  for (const k of Object.keys(creds)) enc[k] = encryptSecret(creds[k]);
  await client
    .from("connections")
    .upsert(
      { user_id: userId, provider, data: enc, updated_at: new Date().toISOString() },
      { onConflict: "user_id,provider" },
    );
}

export async function deleteConnection(
  client: SupabaseClient,
  userId: string,
  provider: Provider,
): Promise<void> {
  await client.from("connections").delete().eq("user_id", userId).eq("provider", provider);
}

/** All user ids that have connected a given provider — for cron to sync everyone. */
export async function listConnectedUserIds(
  admin: SupabaseClient,
  provider: Provider,
): Promise<string[]> {
  const { data } = await admin.from("connections").select("user_id").eq("provider", provider);
  return (data ?? []).map((r) => r.user_id as string);
}

/** All distinct user ids that have any connection — for portfolio-wide crons. */
export async function listAllConnectedUserIds(admin: SupabaseClient): Promise<string[]> {
  const { data } = await admin.from("connections").select("user_id");
  return [...new Set((data ?? []).map((r) => r.user_id as string))];
}
