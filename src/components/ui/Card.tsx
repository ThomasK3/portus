import { type ReactNode } from "react";

export function Card({
  children,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article";
}) {
  return (
    <Tag
      className={`rounded-[--radius-card] border border-border bg-card p-5 ${className}`}
      style={{ borderRadius: "var(--radius-card)" }}
    >
      {children}
    </Tag>
  );
}

export function CardLabel({ children }: { children: ReactNode }) {
  return (
    <div className="text-xs font-medium uppercase tracking-wide text-muted">
      {children}
    </div>
  );
}
