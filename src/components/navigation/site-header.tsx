"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { NAV_ITEMS, activeHref } from "./nav-items";

/** The logo, and on wide screens the four places (phones use the tab bar). */
export function SiteHeader() {
  const active = activeHref(usePathname());
  return (
    <header className="sticky top-0 z-50 border-b-[2.5px] border-ink bg-paper/90 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden md:block">
          <ul className="brut-sm flex items-center gap-1 rounded-full bg-paper p-1">
            {NAV_ITEMS.map((item) => {
              const on = item.href === active;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={on ? "page" : undefined}
                    className={`flex items-center rounded-full px-4 py-1.5 text-sm font-bold ${on ? "border-2 border-ink bg-daily" : "border-2 border-transparent"}`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
