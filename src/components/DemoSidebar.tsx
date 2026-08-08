"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/demo", label: "Dashboard" },
  { href: "/demo/t212", label: "Trading 212" },
  { href: "/demo/crypto", label: "Krypto" },
  { href: "/demo/fingood", label: "Fingood" },
  { href: "/demo/metals", label: "Drahé kovy" },
  { href: "/demo/market", label: "Market" },
];

export function DemoSidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden w-56 shrink-0 flex-col border-r border-border bg-card/40 p-4 md:flex">
      <div className="mb-1 px-2 text-lg font-semibold tracking-tight">Portus</div>
      <div className="mb-6 px-2">
        <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted">
          DEMO · smyšlená data
        </span>
      </div>
      <nav className="flex flex-col gap-1">
        {NAV.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-lg px-3 py-2 text-sm transition-colors ${
                active ? "bg-card text-fg" : "text-muted hover:bg-card hover:text-fg"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <Link
        href="/login"
        className="mt-auto rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-card hover:text-fg"
      >
        → Reálná aplikace
      </Link>
    </aside>
  );
}
