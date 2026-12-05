import type { SectionSlug } from "@/features/sections";

type Props = {
  slug: SectionSlug;
  className?: string;
};

/** Simple original line icons, one per section. Decorative only. */
export function SectionIcon({ slug, className = "size-6" }: Props) {
  const common = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (slug) {
    case "guess":
      // A head with a question mark.
      return (
        <svg {...common}>
          <circle cx="10" cy="8" r="4.5" />
          <path d="M2.5 21c0-4.2 3.4-7 7.5-7s7.5 2.8 7.5 7" />
          <path d="M17.5 4.2c.5-1 1.5-1.7 2.6-1.7 1.5 0 2.6 1.1 2.6 2.4 0 1.9-2.5 2-2.5 3.8" />
          <circle cx="20.2" cy="11.3" r=".9" fill="currentColor" />
        </svg>
      );
  }
}
