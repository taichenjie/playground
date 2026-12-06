import type { ReactNode } from "react";

/** The site's four places, shared by the header (wide screens) and the tab bar (phones). */
export type NavItem = { href: string; label: string; icon: ReactNode };

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: svg(<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />) },
  {
    href: "/daily",
    label: "Daily",
    icon: svg(
      <>
        <rect x="3" y="4" width="7" height="7" rx="1.5" />
        <rect x="14" y="4" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>,
    ),
  },
  {
    href: "/guess",
    label: "Topics",
    icon: svg(
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4.5 4.5" />
      </>,
    ),
  },
  {
    href: "/guess/room",
    label: "Friends",
    icon: svg(
      <>
        <circle cx="8.5" cy="8" r="3.5" />
        <circle cx="17" cy="9" r="2.8" />
        <path d="M2.5 20c0-3.6 2.7-6 6-6s6 2.4 6 6M15 14.3c3.4-.6 6.5 1.6 6.5 5.7" />
      </>,
    ),
  },
];

/** Which item a path belongs to: the room is Friends, any other /guess page is Topics. */
export function activeHref(pathname: string): string {
  if (pathname.startsWith("/guess/room")) return "/guess/room";
  if (pathname.startsWith("/guess")) return "/guess";
  if (pathname.startsWith("/daily")) return "/daily";
  return pathname === "/" ? "/" : "";
}
