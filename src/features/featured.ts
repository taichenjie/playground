import type { SectionSlug } from "@/features/sections";

/**
 * Games highlighted in the homepage "Today" strip. None are playable yet;
 * when a game ships, set `href` to its route and remove `comingSoon`.
 * Names are working titles.
 */
export type FeaturedGame = {
  title: string;
  section: SectionSlug;
  blurb: string;
  meta: string;
  href?: string;
  comingSoon?: boolean;
};

export const featuredGames: FeaturedGame[] = [
  {
    title: "Pixiq Daily",
    section: "guess",
    blurb: "Six pictures, two minutes, the same six for everyone: a face, a place, a dish, an animal, a thing and a brand.",
    meta: "~2 min",
    href: "/daily",
  },
  {
    title: "Guess the Face",
    section: "guess",
    blurb: "Athletes, celebrities and creators, sharpening as the clock runs. Play today’s ten or mix your own: one club, one K-pop group, one sport.",
    meta: "Daily Ten",
    href: "/guess/faces",
  },
  {
    title: "Play with friends",
    section: "guess",
    blurb: "Live rooms for up to 8. Same photo, same moment: the fastest correct answer scores.",
    meta: "Live",
    href: "/guess/room",
  },
];
