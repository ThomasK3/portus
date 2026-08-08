import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Run on everything except static assets and the API cron/sync routes
  // (those authenticate via CRON_SECRET / service role, not the user session).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/cron|api/sync|api/backfill|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
