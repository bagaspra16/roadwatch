"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, Menu, ShieldAlert, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/map", label: "Peta Bahaya" },
  { href: "/report", label: "Laporkan Kerusakan" },
  { href: "/track", label: "Lacak Laporan" },
  { href: "/admin", label: "Admin" },
];

export function SiteHeader({
  variant = "floating",
}: {
  variant?: "floating" | "compact";
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isCompact = variant === "compact";

  return (
    <header
      className={cn(
        "z-50 w-full",
        isCompact
          ? "shrink-0 border-b border-white/10 bg-[#060a08]/75 px-3 sm:px-6 py-2 backdrop-blur-xl"
          : "pointer-events-none fixed inset-x-0 top-0 px-3 sm:px-6 pt-3 pb-2"
      )}
    >
      <div
        className={cn(
          "mx-auto flex items-center justify-between gap-3 pointer-events-auto",
          isCompact ? "max-w-[1600px]" : "max-w-7xl"
        )}
      >
        <div
          className={cn(
            "flex items-center gap-2 rounded-full text-white",
            isCompact
              ? "px-1 py-0.5"
              : "glass-pill px-2.5 py-1.5"
          )}
        >
          <Link
            href="/"
            className="flex items-center gap-2 rounded-full px-2 py-1 text-sm font-semibold tracking-tight text-white hover:opacity-90"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#ff6b6f] to-[#b31220] text-white shadow-[0_8px_24px_-8px_rgba(225,29,46,0.8)]">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="display-font text-[18px] tracking-tight">
                MataJalan
              </span>
              <span className="mt-0.5 font-mono text-[7px] font-semibold uppercase tracking-[0.34em] text-white/55">
                Audit sipil
              </span>
            </span>
          </Link>

          <nav
            aria-label="Utama"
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
                    "rounded-full px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] transition-all min-h-[34px] inline-flex items-center",
                    active
                      ? "bg-white text-[#07100c] shadow-[0_8px_24px_-12px_rgba(255,255,255,0.8)]"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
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
            className={cn(
              "hidden sm:inline-flex items-center gap-2 rounded-full border px-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-white transition-all",
              isCompact ? "min-h-[38px] py-1.5" : "min-h-[42px] py-2",
              pathname === "/report"
                ? "border-[#ff8a8d]/45 bg-[#ff5a5f]/20 text-white"
                : "border-white/20 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_18px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl hover:bg-white/20"
            )}
          >
            <MapPin className="h-3.5 w-3.5 text-[#ff8a8d]" aria-hidden="true" />
            Laporkan Kerusakan Jalan
          </Link>

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-xl"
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
          aria-label="Seluler"
          className={cn(
            "glass-strong md:hidden pointer-events-auto rounded-3xl p-3 text-white shadow-xl",
            isCompact
              ? "fixed inset-x-3 top-14 z-50"
              : "mx-auto mt-2 max-w-7xl"
          )}
        >
          <ul className="flex flex-col gap-1">
            <li>
              <Link
                href="/"
                onClick={() => setMenuOpen(false)}
                className={cn(
                  "flex min-h-[44px] items-center rounded-2xl px-4 text-sm font-medium",
                  pathname === "/"
                    ? "bg-white text-[#07100c]"
                    : "text-slate-200 hover:bg-white/10"
                )}
              >
                Beranda
              </Link>
            </li>
            {NAV_LINKS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(`${item.href}/`));
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={cn(
                      "flex min-h-[44px] items-center rounded-2xl px-4 text-sm font-medium",
                      active
                        ? "bg-white text-[#07100c]"
                        : "text-slate-200 hover:bg-white/10"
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
