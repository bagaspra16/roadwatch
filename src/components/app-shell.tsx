"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import FolioFoldMenu, { type FoldLink } from "@/components/ui/folio-fold-menu";

const FOLD_LINKS: FoldLink[] = [
  { label: "Overview", href: "/" },
  { label: "Report Damage", href: "/report" },
  { label: "Hazard Map", href: "/map" },
  { label: "Track Report", href: "/track" },
  { label: "How it works", href: "/how-it-works" },
  { label: "Admin", href: "/admin" },
];

/**
 * The hero photograph is the fixed stage behind every route. Keeping it on the
 * fold-menu root (instead of inside the scrollable page) means the background
 * stays still while compact page content scrolls on small screens.
 */
const PAGE_BACKGROUND =
  "radial-gradient(1200px 820px at 12% -8%, rgba(52,211,153,0.15), transparent 62%), " +
  "linear-gradient(180deg, rgba(6,10,8,0.34) 0%, rgba(6,10,8,0.68) 52%, rgba(6,10,8,0.94) 100%), " +
  "url('/roadwatch-hero.webp') center 30% / cover no-repeat, #060a08";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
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
        Roadwatch
      </span>
    </Link>
  );

  return (
    <FolioFoldMenu
      brand={brand}
      links={FOLD_LINKS}
      accent="#7dd3a7"
      background={PAGE_BACKGROUND}
      pageBackground="transparent"
      height="100dvh"
      scrollablePage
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
      <main
        id="main-content"
        tabIndex={-1}
        className="relative flex min-h-dvh flex-col"
      >
        {children}
      </main>
    </FolioFoldMenu>
  );
}
