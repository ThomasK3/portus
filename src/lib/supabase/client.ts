import { createBrowserClient } from "@supabase/ssr";

// Browser client — uses the anon key only. Safe to ship to the client.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
