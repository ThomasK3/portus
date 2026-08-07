import { type ReactNode } from "react";

const base =
  "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent tnum";

export function Label({ children }: { children: ReactNode }) {
  return (
    <label className="mb-1 block text-xs uppercase tracking-wide text-muted">
      {children}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={base} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={base} />;
}
