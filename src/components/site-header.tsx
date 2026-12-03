"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, Menu, ShieldAlert, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/map", label: "Hazard Map" },
  { href: "/report", label: "Report Damage" },
  { href: "/track", label: "Track Report" },
  { href: "/admin", label: "Admin" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full px-3 sm:px-6 pt-3 pb-2 pointer-events-none">
      <div className="mx-auto max-w-7xl flex items-center justify-between gap-3 pointer-events-auto">
        <div className="flex items-center gap-2 rounded-full border border-zinc-800/80 bg-[#111214]/95 px-2.5 py-1.5 text-white shadow-lg backdrop-blur-sm">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-full px-2 py-1 text-sm font-semibold tracking-tight text-white hover:opacity-90"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e11d2e] text-white">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-semibold tracking-tight">ROADWATCH</span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-1 pl-2"
          >
            {NAV_LINKS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-xs font-medium uppercase tracking-wider transition-colors min-h-[36px] inline-flex items-center",
                    active
                      ? "bg-white text-[#111214]"
                      : "text-zinc-300 hover:bg-white/10 hover:text-white"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/report"
            className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#111214] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white shadow-lg hover:bg-[#e11d2e] transition-colors min-h-[44px]"
          >
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Report Road Damage
          </Link>

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#111214] text-white shadow-lg"
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile"
          className="md:hidden pointer-events-auto mx-auto mt-2 max-w-7xl rounded-2xl border border-zinc-800 bg-[#111214] p-3 text-white shadow-xl"
        >
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={cn(
                      "flex min-h-[48px] items-center rounded-xl px-4 text-sm font-medium",
                      active
                        ? "bg-white text-[#111214]"
                        : "text-zinc-200 hover:bg-white/10"
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
