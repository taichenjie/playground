"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, activeHref } from "./nav-items";

/** Phones: the four places in a bar along the bottom, in thumb reach. */
export function TabBar() {
  const active = activeHref(usePathname());
  return (
    <nav
      data-tab-bar
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-50 border-t-[2.5px] border-ink bg-paper pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        {NAV_ITEMS.map((item) => {
          const on = item.href === active;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${on ? "font-extrabold" : "font-semibold text-ink-soft"}`}
              >
                <span className={`rounded-full px-3 py-0.5 ${on ? "bg-daily text-ink" : ""}`}>{item.icon}</span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
