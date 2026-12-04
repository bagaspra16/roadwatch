"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import FolioFoldMenu, { type FoldLink } from "@/components/ui/folio-fold-menu";

const FOLD_LINKS: FoldLink[] = [
  { label: "Ringkasan", href: "/" },
  { label: "Peta Bahaya", href: "/map" },
  { label: "Laporkan Kerusakan", href: "/report" },
  { label: "Lacak Laporan", href: "/track" },
  { label: "Admin", href: "/admin" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isHome = pathname === "/";
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const brand = (
    <Link
      href="/"
      onClick={() => setMenuOpen(false)}
      className="inline-flex items-center gap-2.5 rounded-full py-0.5 pr-2 text-white transition-opacity hover:opacity-90"
    >
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#ff6b6f] to-[#b31220] text-white shadow-[0_8px_24px_-8px_rgba(225,29,46,0.8)]">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <span className="display-font text-[20px] leading-none tracking-tight">
        MataJalan
      </span>
    </Link>
  );

  return (
    <FolioFoldMenu
      brand={brand}
      links={FOLD_LINKS}
      accent="#7dd3a7"
      background="#060a08"
      pageBackground="#060a08"
      height="100dvh"
      scrollablePage={isHome}
      activeHref={pathname}
      open={menuOpen}
      onOpenChange={setMenuOpen}
      onNavigate={(link) => {
        setMenuOpen(false);
        if (link.href && link.href !== pathname) {
          router.push(link.href);
        }
      }}
    >
      {isHome ? (
        <main id="main-content" tabIndex={-1} className="relative min-h-full">
          {children}
        </main>
      ) : (
        <div className="flex h-full w-full flex-col overflow-hidden bg-[radial-gradient(1100px_760px_at_12%_-12%,rgba(52,211,153,0.14),transparent_62%),radial-gradient(900px_680px_at_92%_-4%,rgba(255,90,95,0.11),transparent_58%),linear-gradient(180deg,#060a08_0%,#08110c_46%,#060a08_100%)] pt-[62px]">
          <main
            id="main-content"
            tabIndex={-1}
            className="relative flex flex-1 min-h-0 flex-col overflow-hidden"
          >
            {children}
          </main>
          <footer className="hidden sm:flex h-7 shrink-0 items-center justify-between border-t border-white/10 bg-black/30 px-4 sm:px-6 text-[11px] text-slate-400 backdrop-blur-md">
            <span>
              Audit Sipil MataJalan · Registri bahaya publik anonim yang
              melengkapi{" "}
              <a
                href="https://www.lapor.go.id/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-200 underline decoration-white/25 underline-offset-2 hover:text-[#7dd3a7]"
              >
                SP4N-LAPOR!
              </a>
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              Tanpa login warga · Triase AI bantuan &amp; audit 30/60/90 hari
            </span>
          </footer>
        </div>
      )}
    </FolioFoldMenu>
  );
}
