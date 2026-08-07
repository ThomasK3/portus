import { Card } from "./ui/Card";

// Shown when Supabase env vars aren't set yet, so pages render instead of crashing.
export function SetupNotice() {
  return (
    <Card>
      <h2 className="mb-2 text-lg font-semibold">Dokonči nastavení</h2>
      <p className="mb-3 text-sm text-muted">
        Supabase zatím není nakonfigurovaný. Zkopíruj{" "}
        <code className="rounded bg-border/60 px-1">.env.example</code> do{" "}
        <code className="rounded bg-border/60 px-1">.env.local</code>, doplň
        Supabase URL a klíče a spusť SQL migraci z{" "}
        <code className="rounded bg-border/60 px-1">
          supabase/migrations/0001_init.sql
        </code>
        . Detaily v README.
      </p>
    </Card>
  );
}
