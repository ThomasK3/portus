"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "./nav-items";
import { PrivacyToggle } from "./PrivacyToggle";

// Top bar + collapsible menu for small screens (the sidebar is desktop-only).
export function MobileNav({ userEmail }: { userEmail?: string | null }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="no-print sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur md:hidden">
      <div className="flex items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-semibold tracking-tight" onClick={() => setOpen(false)}>
          Portus
        </Link>
        <div className="flex items-center gap-2">
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ background: userEmail ? "var(--color-up)" : "var(--color-down)" }}
          />
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label="Menu"
            className="rounded-lg px-2 py-1 text-xl leading-none hover:bg-card"
          >
            {open ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {open && (
        <nav className="max-h-[75vh] overflow-y-auto border-t border-border p-3">
          <div className="mb-2 truncate px-3 text-xs text-muted" title={userEmail ?? "nepřihlášen"}>
            {userEmail ?? "nepřihlášen"}
          </div>
          <div className="flex flex-col gap-1">
            {NAV.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`rounded-lg px-3 py-2.5 text-sm transition-colors ${
                    active ? "bg-card text-fg" : "text-muted hover:bg-card hover:text-fg"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <PrivacyToggle />
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="rounded-lg px-3 py-2 text-sm text-muted hover:text-fg"
              >
                Odhlásit
              </button>
            </form>
          </div>
        </nav>
      )}
    </div>
  );
}
