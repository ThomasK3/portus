"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Single-account login (spec §1/§8). Sign in with email + password. Create the one
// user in the Supabase dashboard (Authentication → Users) — there is no sign-up UI.
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const configured =
    !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      setError("Chybí NEXT_PUBLIC_SUPABASE_URL / ANON_KEY (nastav ve Vercelu a redeploy).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(error.message);
        setLoading(false);
        return;
      }
      // Keep the loading overlay up through the navigation so it never looks frozen.
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Přihlášení selhalo.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      {loading && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-bg/85 backdrop-blur">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-accent" />
          <span className="text-sm text-muted">Přihlašuji…</span>
        </div>
      )}
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-[12px] border border-border bg-card p-6"
      >
        <h1 className="mb-1 text-xl font-semibold">Portus</h1>
        <p className="mb-6 text-sm text-muted">Přihlaš se do dashboardu.</p>

        <label className="mb-1 block text-xs uppercase tracking-wide text-muted">Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="mb-4 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
        />

        <label className="mb-1 block text-xs uppercase tracking-wide text-muted">Heslo</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="mb-4 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
        />

        {error && <p className="mb-4 text-sm text-[var(--color-down)]">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {loading ? "Přihlašuji…" : "Přihlásit"}
        </button>

        <div className="mt-4 border-t border-border pt-4 text-center">
          <Link
            href="/demo"
            className="inline-block w-full rounded-lg border border-border px-3 py-2 text-sm text-muted transition-colors hover:bg-card-hover hover:text-fg"
          >
            Vyzkoušet demo →
          </Link>
        </div>
      </form>
    </div>
  );
}
