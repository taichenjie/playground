/**
 * The product sections. Navigation, homepage cards and section landing
 * pages are all generated from this list, so adding or renaming a section
 * only needs a change here (plus its route folder in src/app).
 *
 * Tailwind only generates classes it can see as complete strings, so the
 * accent classes are written out in full.
 */

import { GUESS_SLUGS, SETUPS, UPCOMING } from "./guess/setups";

export type SectionSlug = "guess";

export type PlannedFormat = {
  name: string;
  blurb: string;
  /** Shorter label for tabs, if the name is long. */
  short?: string;
  /** Set once the game is playable. */
  href?: string;
};

export type Section = {
  slug: SectionSlug;
  name: string;
  shortName: string;
  href: `/${SectionSlug}`;
  tagline: string;
  description: string;
  planned: PlannedFormat[];
  /** Optional notice shown prominently on the section page. */
  notice?: { title: string; body: string };
  accent: {
    /** Background class in the section colour. */
    bg: string;
    /** Text class in the section colour (use on ink backgrounds only). */
    text: string;
    /** Raw colour for JS-driven animation (must match globals.css). */
    hex: string;
  };
};

export const sections: Section[] = [
  {
    slug: "guess",
    name: "Guess",
    shortName: "Guess",
    href: "/guess",
    tagline: "See it. Name it. Faster than anyone.",
    description:
      "Name the face, the country, the dish, the animal, the object or the brand before the picture comes into focus. Every section has its own Daily Ten and streak, plus free play where you mix any filters you like, down to the smallest niche.",
    planned: [
      {
        name: "Pixiq Daily",
        blurb: "Six pictures at once, two minutes, the same six for everyone: a face, a place, a dish, an animal, a thing and a brand.",
        href: "/daily",
      },
      ...GUESS_SLUGS.map((slug) => ({ name: SETUPS[slug].name, blurb: SETUPS[slug].blurb, href: `/guess/${slug}` })),
      {
        name: "Play with friends",
        blurb: "Live rooms for up to 8: everyone sees the same photo at the same moment, the fastest correct answer scores, first to the target wins.",
        href: "/guess/room",
      },
      ...UPCOMING,
    ],
    accent: { bg: "bg-faces", text: "text-faces", hex: "#a78bfa" },
  },
];

export function getSection(slug: SectionSlug): Section {
  const section = sections.find((s) => s.slug === slug);
  if (!section) throw new Error(`Unknown section: ${slug}`);
  return section;
}
