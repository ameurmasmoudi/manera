"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChatCircleText, ClockCounterClockwise, CoatHanger, ImagesSquare, UserCircle } from "@phosphor-icons/react";
import { BoutonFace } from "./bouton";

const LINKS = [
  { href: "/stylist", label: "Stylist", Icon: ChatCircleText },
  { href: "/history", label: "History", Icon: ClockCounterClockwise },
  { href: "/wardrobe", label: "Wardrobe", Icon: CoatHanger },
  { href: "/references", label: "Inspo", Icon: ImagesSquare },
  { href: "/profile", label: "Profile", Icon: UserCircle },
];

/** Top bar on desktop, bottom tab bar on phones (thumb reach). */
export function Nav() {
  const pathname = usePathname();
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <header className="sticky top-0 z-20 hidden border-b border-line bg-bg/85 backdrop-blur md:block">
        <nav className="mx-auto flex h-16 max-w-5xl items-center gap-8 px-6">
          <Link href="/stylist" className="group flex items-center gap-2">
            <BoutonFace size={30} className="transition-transform duration-300 group-hover:-rotate-12" />
            <span className="font-display text-xl font-bold lowercase tracking-tight">manera</span>
          </Link>
          <div className="flex gap-1">
            {LINKS.map(({ href, label }) => (
              <Link key={href} href={href}
                className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${active(href) ? "bg-accent font-medium text-on-accent" : "text-muted hover:bg-surface hover:text-ink"}`}>
                {label}
              </Link>
            ))}
          </div>
        </nav>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg-deep/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {LINKS.map(({ href, label, Icon }) => (
            <Link key={href} href={href}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] ${active(href) ? "text-accent" : "text-muted"}`}>
              <Icon size={22} weight={active(href) ? "fill" : "regular"} className={active(href) ? "-translate-y-0.5 transition-transform" : "transition-transform"} />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
