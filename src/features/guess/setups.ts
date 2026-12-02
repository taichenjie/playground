/*
 * The Guess sections. A section is only a setup: which part of the library
 * it plays, which filters it offers, how a round is spread out and what the
 * screens say. The play screen, results page, filter menu, daily rounds,
 * streaks, challenge links and ratings are shared (see logic.ts and
 * components/guess-game.tsx), so a new section is mostly a new entry here.
 *
 * Pure data and small functions: imported by the browser and the server.
 */

import type { FacetFilter, Facets } from "../../lib/guess/filters.ts";
import type { RevealKind } from "./logic.ts";

export type GuessSlug = "celebrity" | "athlete" | "youtuber";

export type FacetOption = { id: string; label: string; note?: string };

export type FacetSetup = {
  /** The facet's name in the library and in links (?sport=Football,Tennis). */
  id: string;
  label: string;
  /** Label of the "no filter" chip. */
  anyLabel: string;
  /** Fixed choices. Left out, the menu lists whatever values the library has, most common first. */
  options?: FacetOption[];
  /**
   * For facets with hundreds of values (teams, groups): the menu shows this
   * many of the biggest, plus a search box for the rest.
   */
  top?: number;
  /** Library values in name order ("1990s", "2000s"…) instead of most common first. */
  byName?: boolean;
};

export type GuessSetup = {
  slug: GuessSlug;
  /** Full name, e.g. "Guess the Athlete". */
  name: string;
  /** Short name for chips and the hub. */
  short: string;
  blurb: string;
  /** Tailwind background class for the section colour (written out in full for Tailwind). */
  bg: string;
  /** The library section the answers live in (src/lib/guess/db.ts). */
  library: string;
  /** What every round in this section is limited to, before the player's filters. */
  base: FacetFilter;
  /**
   * Extra limits while the player hasn't picked any filter (the Daily Ten,
   * and free play's "Everyone"): only people known well beyond their own
   * country or niche. Picking any filter shows everyone who matches it.
   */
  unfiltered?: FacetFilter;
  /** Filters offered in free play, in menu order. */
  facets: FacetSetup[];
  /**
   * Spread in a round: at most `max` of the ten share a value of `facet`
   * (relaxed only if the pool can't fill the round). Skipped when the player
   * filtered that facet themselves.
   */
  caps: { facet: string; max: number }[];
  clue: {
    kind: "photo";
    /** How the photo comes into view (see revealFrame). */
    reveal: RevealKind;
    /** "face", "player": used in "Face 3 of 10". */
    noun: string;
    prompt: string;
    placeholder: string;
    /** One line under the answer box on what counts. */
    rule: string;
  };
  /** Short description given by a hint (with the initials) and shown under the name once a clue is over, e.g. "Singer · Korean". */
  tag: (facets: Facets) => string;
  /** Titles for a round's score, highest first. */
  ranks: [number, string][];
};

export const REGIONS: FacetOption[] = [
  { id: "anglo", label: "US & UK", note: "Plus Canada, Ireland, Australia and New Zealand" },
  { id: "europe", label: "Europe" },
  { id: "latam", label: "Latin America", note: "Including Mexico and the Caribbean" },
  { id: "asia", label: "Asia", note: "Outside Korea" },
  { id: "korea", label: "Korea" },
  { id: "africa", label: "Africa" },
];

/** Born in or before this year counts as a legend. */
export const LEGEND_BORN = 1975;
export const ERAS: FacetOption[] = [
  { id: "legends", label: "Legends", note: `Born ${LEGEND_BORN} or earlier` },
  { id: "now", label: "Now", note: `Born after ${LEGEND_BORN}` },
];

export const ROLES: FacetOption[] = [
  { id: "singers", label: "Singers" },
  { id: "actors", label: "Actors" },
  { id: "comedians", label: "Comedians & TV" },
  { id: "public", label: "Public figures", note: "Leaders, founders and household names" },
];

const ROLE_ONE: Record<string, string> = {
  singers: "Singer",
  actors: "Actor",
  comedians: "Comedian / TV personality",
  creators: "YouTuber / internet personality",
  public: "Public figure",
  athletes: "Athlete",
};

const region: FacetSetup = { id: "region", label: "Region", anyLabel: "Worldwide", options: REGIONS };
const era: FacetSetup = { id: "era", label: "Era", anyLabel: "Any era", options: ERAS };
const worldwide: FacetFilter = { reach: ["global"] };
const gender: FacetSetup = {
  id: "gender",
  label: "Gender",
  anyLabel: "Everyone",
  options: [
    { id: "women", label: "Women" },
    { id: "men", label: "Men" },
  ],
};
const korean = (f: Facets) => (f.region?.includes("korea") ? " · Korean" : "");

const PHOTO = {
  kind: "photo" as const,
  reveal: "blur" as RevealKind,
  noun: "face",
  prompt: "Who’s that?",
  placeholder: "Type their full name…",
  rule: "full name, or a famous first name or surname alone · small typos are forgiven",
};

export const SETUPS: Record<GuessSlug, GuessSetup> = {
  celebrity: {
    slug: "celebrity",
    name: "Guess the Celebrity",
    short: "Celebrity",
    blurb: "Singers, K-pop idols, actors, TV faces and public figures. The photo sharpens as the clock runs down.",
    bg: "bg-music",
    library: "people",
    base: { category: ROLES.map((r) => r.id) },
    unfiltered: worldwide,
    facets: [
      { id: "category", label: "Role", anyLabel: "All roles", options: ROLES },
      region,
      { id: "group", label: "Group", anyLabel: "Any group", top: 12 },
      { id: "genre", label: "Genre", anyLabel: "Any genre" },
      gender,
      era,
    ],
    caps: [
      { facet: "category", max: 3 },
      { facet: "region", max: 4 },
      { facet: "group", max: 2 },
    ],
    clue: PHOTO,
    tag: (f) => `${ROLE_ONE[f.category?.[0] ?? ""] ?? "Celebrity"}${korean(f)}`,
    ranks: [
      [2200, "Red-carpet oracle"],
      [1700, "Paparazzi"],
      [1200, "Front-row regular"],
      [700, "Fan in the crowd"],
      [1, "Squinting at the screen"],
      [0, "Who are these people?"],
    ],
  },
  athlete: {
    slug: "athlete",
    name: "Guess the Athlete",
    short: "Athlete",
    blurb: "Footballers, NBA stars, tennis greats, drivers and more. Pick a sport, a league, even a single club.",
    bg: "bg-sports",
    library: "people",
    base: { category: ["athletes"] },
    unfiltered: worldwide,
    facets: [
      { id: "sport", label: "Sport", anyLabel: "All sports" },
      { id: "league", label: "League", anyLabel: "Any league", top: 12 },
      { id: "team", label: "Team", anyLabel: "Any team", top: 12 },
      { id: "position", label: "Position", anyLabel: "Any position", top: 12 },
      region,
      gender,
      { id: "decade", label: "Played in", anyLabel: "Any decade", byName: true },
    ],
    caps: [
      { facet: "sport", max: 4 },
      { facet: "region", max: 4 },
      { facet: "team", max: 2 },
    ],
    clue: { ...PHOTO, noun: "athlete" },
    tag: (f) => `${f.sport?.[0] ?? "Athlete"}${korean(f)}`,
    ranks: [
      [2200, "Hall of famer"],
      [1700, "Commentator"],
      [1200, "Season-ticket holder"],
      [700, "Weekend fan"],
      [1, "Checking the programme"],
      [0, "Who are these people?"],
    ],
  },
  youtuber: {
    slug: "youtuber",
    name: "Guess the YouTuber",
    short: "YouTuber",
    blurb: "YouTubers, streamers and internet personalities. Name them before the thumbnail comes into focus.",
    bg: "bg-faces",
    library: "people",
    base: { category: ["creators"] },
    // A smaller library: the Daily Ten draws from creators known well beyond their own country.
    unfiltered: { reach: ["wide"] },
    facets: [region, gender, era],
    caps: [{ facet: "region", max: 5 }],
    clue: { ...PHOTO, noun: "creator" },
    tag: (f) => `YouTuber / creator${korean(f)}`,
    ranks: [
      [2200, "Always first to the upload"],
      [1700, "Notification squad"],
      [1200, "Subscribed"],
      [700, "Watched a video once"],
      [1, "Still buffering"],
      [0, "Who are these people?"],
    ],
  },
};

export const GUESS_SLUGS = Object.keys(SETUPS) as GuessSlug[];

export const setupFor = (slug: string): GuessSetup | null => (slug in SETUPS ? SETUPS[slug as GuessSlug] : null);

/** Sections on the way, shown on the hub. */
export const UPCOMING: { name: string; blurb: string }[] = [
  { name: "Guess the Country", blurb: "Flags, outlines and landmarks." },
  { name: "Guess the Food", blurb: "Dishes and ingredients from around the world, rare ones included." },
  { name: "Guess the Object", blurb: "Everyday things, tools and oddities." },
  { name: "Guess the Brand", blurb: "Name the brand from its product." },
  { name: "Guess the Anime", blurb: "Series and characters." },
];
