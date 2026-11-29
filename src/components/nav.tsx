"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChatCircleText, ClockCounterClockwise, CoatHanger, ImagesSquare, UserCircle } from "@phosphor-icons/react";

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
      <header className="sticky top-0 z-20 hidden border-b border-line bg-bg/90 backdrop-blur md:block">
        <nav className="mx-auto flex h-16 max-w-5xl items-center gap-8 px-6">
          <Link href="/stylist" className="text-lg font-semibold tracking-tight">Manera</Link>
          <div className="flex gap-1">
            {LINKS.map(({ href, label }) => (
              <Link key={href} href={href}
                className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${active(href) ? "bg-surface text-ink shadow-[0_0_0_1px_var(--line)]" : "text-muted hover:text-ink"}`}>
                {label}
              </Link>
            ))}
          </div>
        </nav>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {LINKS.map(({ href, label, Icon }) => (
            <Link key={href} href={href}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] ${active(href) ? "text-ink" : "text-muted"}`}>
              <Icon size={22} weight={active(href) ? "fill" : "regular"} />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
