"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/portfolio/t212", label: "Trading 212" },
  { href: "/crypto", label: "Krypto" },
  { href: "/fingood", label: "Fingood" },
  { href: "/metals", label: "Drahé kovy" },
  { href: "/real-estate", label: "Nemovitosti" },
  { href: "/market", label: "Market" },
  { href: "/settings", label: "Nastavení" },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden w-56 shrink-0 flex-col border-r border-border bg-card/40 p-4 md:flex">
      <Link href="/" className="mb-6 flex items-center gap-2 px-2">
        <span className="text-lg font-semibold tracking-tight">Portus</span>
      </Link>
      <nav className="flex flex-col gap-1">
        {NAV.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href ||
                (pathname.startsWith(item.href) && item.href !== "/portfolio");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-lg px-3 py-2 text-sm transition-colors ${
                active
                  ? "bg-card text-fg"
                  : "text-muted hover:bg-card hover:text-fg"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <form action="/auth/signout" method="post" className="mt-auto pt-4">
        <button
          type="submit"
          className="w-full rounded-lg px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-card hover:text-fg"
        >
          Odhlásit
        </button>
      </form>
    </aside>
  );
}
