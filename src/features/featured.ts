import { isSectionVisible, type SectionSlug } from "@/features/sections";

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

const allFeaturedGames: FeaturedGame[] = [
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
  {
    title: "Word guess",
    section: "daily-games",
    blurb: "One hidden five-letter word. Six guesses. Same puzzle for everyone today.",
    meta: "~3 min",
    href: "/daily-games/word-guess",
  },
  {
    title: "Guess the song",
    section: "music-tv",
    blurb: "Start with a vague clue and narrow it down. Fewer clues, higher score.",
    meta: "~2 min",
    href: "/music-tv/guess-the-song",
  },
  {
    title: "Mystery career",
    section: "sports",
    blurb: "One club-by-club career path. Name the player before the hints run out.",
    meta: "~2 min",
    href: "/sports/mystery-career",
  },
  {
    title: "Blackjack",
    section: "casino",
    blurb: "Play hands with virtual chips while the strategy coach grades every decision.",
    meta: "Unlimited",
    href: "/casino/blackjack",
  },
];

/** Only games from sections that are shown on the site. */
export const featuredGames: FeaturedGame[] = allFeaturedGames.filter((g) => isSectionVisible(g.section));
