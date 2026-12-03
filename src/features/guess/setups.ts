/*
 * The Guess sections. A section is only a setup: which part of the library
 * it plays, which filters it offers, how a round is spread out and what the
 * screens say. The play screen, results page, filter menu, daily rounds,
 * streaks, challenge links and ratings are shared (see logic.ts and
 * components/guess-game.tsx), so a new section is mostly a new entry here.
 *
 * Pure data and small functions: imported by the browser and the server.
 */

import type { FacetFilter, Facets, Level } from "../../lib/guess/filters.ts";
import { CATEGORIES as ANIMAL_CATEGORIES, REGIONS as ANIMAL_REGIONS, THEMES as ANIMAL_THEMES } from "../animal/roster.ts";
import { CATEGORIES, THEMES as OBJECT_THEMES, categoryLabel } from "../object/categories.ts";
import type { LadderSetup, LevelSetup, RevealKind, ZoomSetup } from "./logic.ts";

export type GuessSlug = "faces" | "country" | "object" | "animal" | "food" | "brand";
import { CUISINES, FOOD_CATEGORIES, PICKER_THEMES, foodTag } from "../food/categories.ts";
import { BRAND_CATEGORIES, BRAND_REGIONS, LEAGUE_OPTIONS, PICKER_THEMES as BRAND_THEMES, brandTag } from "../brand/categories.ts";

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
  /** In the themed picker, reached only through search and themes (no row of chips of its own). */
  searchOnly?: boolean;
};

/**
 * A theme in the picker: an icon card that opens to a group of one facet's
 * values (Guess the Object's "Home" opens to Kitchen, Bathroom, Furniture…).
 * A value written "facet=value" belongs to another facet, so a theme can mix
 * facets (Faces' "Athletes" opens to All athletes, Football, Tennis…). A
 * theme with a single value is a switch: tapping it picks that value.
 */
export type ThemeSetup = { id: string; label: string; icon: string; facet: string; values: string[] };

/** A ready-made mix in the picker, e.g. "Desserts from Japan". `query` is a choiceQuery link form ("type=desserts&cuisine=japanese"). */
export type QuickPick = { label: string; query: string };

export type GuessSetup = {
  slug: GuessSlug;
  /** Full name, e.g. "Guess the Face". */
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
   * Limits while one facet is left unpicked, whatever else is picked. Guess
   * the Animal plays grown animals unless "Baby animals" is picked, and dog
   * and cat breeds only when their category is.
   */
  whileUnpicked?: { facet: string; add: FacetFilter }[];
  /** Filters offered in free play, in menu order. */
  facets: FacetSetup[];
  /**
   * The picker that never overwhelms: a big Play button (random mix), a few
   * rotating quick picks, icon themes that open to their categories, and a
   * search over every filter. Left out, the menu lists every filter as chips.
   */
  themes?: ThemeSetup[];
  quickPicks?: QuickPick[];
  /** A round with no filters, in words ("Whole world"); "Everyone" if left out. */
  allLabel?: string;
  /**
   * Spread in a round: at most `max` of the ten share a value of `facet`
   * (relaxed only if the pool can't fill the round). Skipped when the player
   * filtered that facet themselves.
   */
  caps: { facet: string; max: number }[];
  /** The section's own words for a difficulty choice (Guess the Country's Hard is "Geography nerd"). Every section has the same four (see LEVELS). */
  levelLabels?: Partial<Record<Level, Partial<Omit<LevelSetup, "id">>>>;
  clue: {
    kind: "photo";
    /** How the photo comes into view (see revealFrame). */
    reveal: RevealKind;
    /** For reveal "ladder": the photo steps and their timing. */
    ladder?: LadderSetup;
    /** Names of the step tiers when "First photo"… doesn't fit, e.g. a stepped zoom's "Closest view". */
    stepLabels?: string[];
    /** For reveal "zoom": how far in it starts, how long it takes to pull back, and whether in steps. */
    zoom?: ZoomSetup;
    /**
     * A facet read from each photo's kind instead of its answer: Guess the
     * Animal's "photo" (adult or baby), so "Baby animals" plays the young
     * photos of the same animals.
     */
    kindFacet?: string;
    /**
     * Hints. Left out: a hint button (tag and initials, half points). For a
     * ladder: no button, and in `freeAtLastPhoto` levels the tag (the
     * continent) shows by itself with the last photo, at no cost.
     */
    hint?: { button: false; freeAtLastPhoto: Level[] };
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

/** Who a face is: Faces' three themes are Athletes, Celebrities (the four middle roles) and Creators. */
export const WHO: FacetOption[] = [
  { id: "athletes", label: "Athletes", note: "Footballers, NBA stars, tennis greats, drivers and more" },
  { id: "singers", label: "Singers", note: "Including K-pop idols and bands" },
  { id: "actors", label: "Actors" },
  { id: "comedians", label: "Comedians & TV" },
  { id: "public", label: "Public figures", note: "Leaders, founders and household names" },
  { id: "creators", label: "Creators", note: "YouTubers, streamers and internet personalities" },
];
const CELEBRITY_ROLES = ["singers", "actors", "comedians", "public"];

/** The sports and music genres the Faces themes open to; the rest are a search away. */
const TOP_SPORTS = ["Football", "Basketball", "Tennis", "American football", "Baseball", "Ice hockey", "Cricket", "Motor racing", "Combat sports", "Athletics"];
const TOP_GENRES = ["Pop", "K-pop", "Hip hop", "R&B & soul", "Rock", "Latin", "J-pop", "C-pop", "Country & folk", "Dance & electronic", "Indian"];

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

/** Continents for Guess the Country. Russia and Turkey count as Europe; Egypt as Africa. */
export const CONTINENTS: FacetOption[] = [
  { id: "europe", label: "Europe" },
  { id: "asia", label: "Asia", note: "Including the Middle East" },
  { id: "africa", label: "Africa" },
  { id: "north-america", label: "North America", note: "Including Central America and the Caribbean" },
  { id: "south-america", label: "South America" },
  { id: "oceania", label: "Oceania" },
];
export const continentLabel = (id: string | undefined) => CONTINENTS.find((c) => c.id === id)?.label ?? "Somewhere";

export const SETUPS: Record<GuessSlug, GuessSetup> = {
  faces: {
    slug: "faces",
    name: "Guess the Face",
    short: "Faces",
    blurb: "Athletes, celebrities and creators: footballers, NBA stars, singers, K-pop idols, actors, YouTubers and streamers. The photo sharpens as the clock runs down.",
    bg: "bg-music",
    library: "people",
    base: { category: WHO.map((r) => r.id) },
    facets: [
      { id: "category", label: "Who", anyLabel: "Everyone", options: WHO },
      { id: "sport", label: "Sport", anyLabel: "All sports" },
      { id: "league", label: "League", anyLabel: "Any league", top: 12, searchOnly: true },
      { id: "team", label: "Team", anyLabel: "Any team", top: 12, searchOnly: true },
      { id: "position", label: "Position", anyLabel: "Any position", top: 12, searchOnly: true },
      { id: "group", label: "Group", anyLabel: "Any group", top: 12, searchOnly: true },
      { id: "genre", label: "Genre", anyLabel: "Any genre" },
      region,
      gender,
      era,
      { id: "decade", label: "Played in", anyLabel: "Any decade", byName: true, searchOnly: true },
    ],
    themes: [
      { id: "athletes", label: "Athletes", icon: "🏅", facet: "category", values: ["athletes", ...TOP_SPORTS.map((s) => `sport=${s}`)] },
      { id: "celebrities", label: "Celebrities", icon: "🌟", facet: "category", values: CELEBRITY_ROLES },
      { id: "creators", label: "Creators", icon: "📹", facet: "category", values: ["creators"] },
      { id: "music", label: "Music", icon: "🎵", facet: "genre", values: TOP_GENRES },
      { id: "region", label: "Where from", icon: "🌍", facet: "region", values: REGIONS.map((r) => r.id) },
      { id: "era", label: "Era & gender", icon: "🕰️", facet: "era", values: [...ERAS.map((e) => e.id), "gender=women", "gender=men"] },
    ],
    quickPicks: [
      { label: "⚽ Premier League", query: "league=Premier League" },
      { label: "🏀 NBA", query: "league=National Basketball Association" },
      { label: "🇰🇷 K-pop idols", query: "genre=K-pop" },
      { label: "📹 YouTubers & streamers", query: "category=creators" },
      { label: "🎬 Actors", query: "category=actors" },
      { label: "🎾 Tennis", query: "sport=Tennis" },
      { label: "🎤 Hip hop", query: "genre=Hip hop" },
      { label: "🏎️ Motor racing", query: "sport=Motor racing" },
      { label: "⭐ Legends", query: "era=legends" },
      { label: "⚽ La Liga", query: "league=La Liga" },
      { label: "🏈 NFL", query: "league=National Football League" },
      { label: "🌎 Latin music", query: "genre=Latin" },
      { label: "🎙️ Singers", query: "category=singers" },
      { label: "⚾ Baseball", query: "sport=Baseball" },
      { label: "😂 Comedians & TV", query: "category=comedians" },
      { label: "🏛️ Public figures", query: "category=public" },
    ],
    caps: [
      { facet: "category", max: 4 },
      { facet: "region", max: 4 },
      { facet: "sport", max: 3 },
      { facet: "team", max: 2 },
      { facet: "group", max: 2 },
    ],
    clue: PHOTO,
    tag: (f) => {
      const who = f.category?.[0] ?? "";
      const one = who === "athletes" ? (f.sport?.[0] ?? "Athlete") : (ROLE_ONE[who] ?? "Famous face");
      return `${one}${korean(f)}`;
    },
    ranks: [
      [2200, "Red-carpet oracle"],
      [1700, "Paparazzi"],
      [1200, "Front-row regular"],
      [700, "Fan in the crowd"],
      [1, "Squinting at the screen"],
      [0, "Who are these people?"],
    ],
  },
  country: {
    slug: "country",
    name: "Guess the Country",
    short: "Country",
    blurb: "Four photos, hardest first: a street or view, a dish or festival, a landmark, then the flag or map. Name the country on the earliest photo you can.",
    bg: "bg-daily",
    library: "countries",
    base: {},
    facets: [{ id: "continent", label: "Continent", anyLabel: "Whole world", options: CONTINENTS }],
    allLabel: "Whole world",
    caps: [{ facet: "continent", max: 4 }],
    levelLabels: {
      mix: { note: "The 50 best-known countries; every country once you pick a continent" },
      easy: { note: "Countries everyone knows; the continent shows with the last photo" },
      medium: { note: "The rest of the 50 best-known countries" },
      hard: { label: "Geography nerd", note: "The little-known countries" },
    },
    clue: {
      kind: "photo",
      reveal: "ladder",
      ladder: {
        steps: [
          ["street", "nature"],
          ["food", "culture"],
          ["landmark"],
          ["flag", "map", "money"],
        ],
        stepSeconds: 6,
      },
      hint: { button: false, freeAtLastPhoto: ["easy"] },
      noun: "country",
      prompt: "Which country?",
      placeholder: "Type the country…",
      rule: "the country’s name; short forms like USA or UK work · small typos are forgiven",
    },
    tag: (f) => continentLabel(f.continent?.[0]),
    ranks: [
      [2000, "Globetrotter"],
      [1500, "Seasoned traveller"],
      [1000, "Backpacker"],
      [500, "Weekend tourist"],
      [1, "Reading the map upside down"],
      [0, "Where am I?"],
    ],
  },
  object: {
    slug: "object",
    name: "Guess the Object",
    short: "Object",
    blurb: "Each photo starts right up close on a detail and pulls back in four steps. Name the thing on the closest view you can.",
    bg: "bg-faces",
    library: "objects",
    base: {},
    facets: [{ id: "category", label: "Category", anyLabel: "Everything", options: [...CATEGORIES] }],
    themes: OBJECT_THEMES.map((t) => ({ ...t, facet: "category" })),
    quickPicks: [
      { label: "Kitchen drawer", query: "category=kitchen" },
      { label: "Toolbox", query: "category=tools" },
      { label: "Old-school tech", query: "category=vintage" },
      { label: "Make some noise", query: "category=music" },
      { label: "Lab day", query: "category=science" },
      { label: "Down at the harbour", query: "category=fishing" },
      { label: "Game night", query: "category=board-games,toys" },
      { label: "At the doctor’s", query: "category=medical" },
      { label: "Bar & barista", query: "category=bar" },
      { label: "Into battle", query: "category=military" },
      { label: "Around the world at home", query: "category=asian,religious" },
      { label: "Camp out", query: "category=camping" },
      { label: "On the farm", query: "category=farm" },
      { label: "Gadget nerd", query: "category=tech,space" },
      { label: "Crafty", query: "category=arts" },
      { label: "Game day", query: "category=sports" },
    ],
    allLabel: "Everything",
    caps: [{ facet: "category", max: 3 }],
    levelLabels: {
      easy: { note: "Everyday things you’d find at home, work or school" },
      hard: { note: "Odd things: specialist tools, old gadgets, rare kit" },
    },
    clue: {
      kind: "photo",
      reveal: "zoom",
      zoom: { from: 4.5, seconds: 20, steps: 4 },
      stepLabels: ["Closest view", "Second view", "Third view", "Whole photo"],
      noun: "object",
      prompt: "What’s this?",
      placeholder: "Type the object…",
      rule: "the thing’s name; other common names and UK/US words work · small typos are forgiven",
    },
    tag: (f) => categoryLabel(f.category?.[0]),
    ranks: [
      [2000, "Eagle eye"],
      [1500, "Antique dealer"],
      [1000, "Handy at home"],
      [500, "Rummaging in the drawer"],
      [1, "What even is that?"],
      [0, "Seen nothing"],
    ],
  },
  animal: {
    slug: "animal",
    name: "Guess the Animal",
    short: "Animal",
    blurb: "Mammals, birds, sea life, reptiles, bugs, pets and farm animals. Each photo starts on a close-up and zooms out: name it before you see the whole animal.",
    bg: "bg-faces",
    library: "animals",
    base: {},
    whileUnpicked: [
      // Breeds only when picked (a dog is "Beagle" there); grown animals unless "Baby animals" is picked.
      { facet: "category", add: { pool: ["main"] } },
      { facet: "photo", add: { photo: ["adult"] } },
    ],
    facets: [
      { id: "category", label: "Kind of animal", anyLabel: "All animals", options: ANIMAL_CATEGORIES.map((c) => ({ id: c.id, label: c.label, ...(c.note ? { note: c.note } : {}) })) },
      { id: "region", label: "Where it lives", anyLabel: "Anywhere", options: ANIMAL_REGIONS },
      {
        id: "photo",
        label: "Photos",
        anyLabel: "Grown-ups",
        // Left unpicked, grown animals only (see `whileUnpicked`).
        options: [{ id: "baby", label: "Baby animals", note: "Cubs, chicks, calves and more" }],
      },
    ],
    themes: ANIMAL_THEMES.map((t) => ({ ...t, facet: "category", values: ANIMAL_CATEGORIES.filter((c) => c.theme === t.id).map((c) => c.id) })),
    quickPicks: [
      { label: "🍼 Baby animals", query: "photo=baby" },
      { label: "🐼 Asian wildlife", query: "region=as" },
      { label: "🦒 African safari", query: "category=hoofed,primates,safari,wild-cats,wild-dogs&region=af" },
      { label: "🦘 Down Under", query: "region=au" },
      { label: "🐋 Ocean giants", query: "category=sharks,whales" },
      { label: "🕷️ Creepy-crawlies", query: "category=bees,beetles,creepy,spiders" },
      { label: "🦅 Birds of prey", query: "category=raptors" },
      { label: "🐕 Dog breeds", query: "category=dog-breeds" },
      { label: "🐧 Polar animals", query: "region=po" },
      { label: "🐄 On the farm", query: "category=farm" },
      { label: "🐍 Snakes", query: "category=snakes" },
      { label: "🐈 Cat breeds", query: "category=cat-breeds" },
    ],
    allLabel: "All animals",
    caps: [
      { facet: "theme", max: 4 },
      { facet: "category", max: 2 },
    ],
    clue: {
      kind: "photo",
      reveal: "zoom",
      zoom: { from: 5, seconds: 6 },
      kindFacet: "photo",
      noun: "animal",
      prompt: "Which animal?",
      placeholder: "Type the animal…",
      rule: "its everyday name; “elephant” or “penguin” is enough for most · small typos are forgiven",
    },
    tag: (f) => ANIMAL_CATEGORIES.find((c) => c.id === f.category?.[0])?.label ?? "Animal",
    ranks: [
      [2200, "Wildlife ranger"],
      [1700, "Nature documentary narrator"],
      [1200, "Zookeeper"],
      [700, "Weekend birdwatcher"],
      [1, "Squinting through binoculars"],
      [0, "Is that a dog?"],
    ],
  },
  food: {
    slug: "food",
    name: "Guess the Food",
    short: "Food",
    blurb: "Dishes, snacks, sweets, drinks, fruit, spices and more, from everyday to rare. One clear photo: name it fast for more points.",
    bg: "bg-casino",
    library: "foods",
    base: {},
    facets: [
      { id: "category", label: "Type", anyLabel: "All food", options: FOOD_CATEGORIES },
      // A filter only: the game never says where a food comes from.
      { id: "cuisine", label: "Cuisine", anyLabel: "Any cuisine", options: CUISINES },
    ],
    themes: PICKER_THEMES,
    quickPicks: [
      { label: "Noodles & dumplings", query: "category=dumplings,noodles" },
      { label: "Japanese food", query: "cuisine=japanese" },
      { label: "Sweet tooth", query: "category=cakes,candy,cookies,desserts,frozen,pastries,puddings" },
      { label: "Tropical fruit", query: "category=tropical" },
      { label: "Korean food", query: "cuisine=korean" },
      { label: "Street food", query: "category=street" },
      { label: "Southeast Asian food", query: "cuisine=southeast-asian" },
      { label: "Spice rack", query: "category=spices" },
      { label: "Cheese board", query: "category=charcuterie,cheese" },
      { label: "Italian food", query: "cuisine=italian" },
      { label: "Drinks & cocktails", query: "category=cocktails,coffee,drinks,soft,spirits,tea" },
      { label: "Indian food", query: "cuisine=indian" },
      { label: "Bakery", query: "category=breads,pastries" },
      { label: "Thai food", query: "cuisine=thai" },
      { label: "From the sea", query: "category=fish,shellfish" },
      { label: "Chinese food", query: "cuisine=chinese" },
    ],
    allLabel: "Everything",
    caps: [
      { facet: "theme", max: 3 },
      { facet: "category", max: 2 },
    ],
    levelLabels: {
      easy: { note: "Everyday food most people know" },
      hard: { label: "Food nerd", note: "Rare dishes and ingredients" },
    },
    clue: {
      kind: "photo",
      reveal: "instant",
      noun: "food",
      prompt: "What’s this?",
      placeholder: "Type its name…",
      rule: "its English name or its local name · singular or plural · small typos are forgiven",
    },
    tag: (f) => foodTag(f.category?.[0]),
    ranks: [
      [2200, "Head chef"],
      [1700, "Food critic"],
      [1200, "Home cook"],
      [700, "Snacker"],
      [1, "Still reading the menu"],
      [0, "Just here for the bread"],
    ],
  },
  brand: {
    slug: "brand",
    name: "Guess the Brand",
    short: "Brand",
    blurb: "Snacks, sneakers, cars, apps, airlines and sports teams. A product close-up zooms out, or a logo appears tile by tile: name the brand early for more points.",
    bg: "bg-music",
    library: "brands",
    base: {},
    facets: [
      { id: "category", label: "Category", anyLabel: "Every brand", options: BRAND_CATEGORIES.map(({ id, label }) => ({ id, label })) },
      { id: "region", label: "From", anyLabel: "Anywhere", options: BRAND_REGIONS },
      { id: "league", label: "League", anyLabel: "Any league", options: LEAGUE_OPTIONS },
      {
        id: "clue",
        label: "Clues",
        anyLabel: "Products and logos",
        options: [
          { id: "product", label: "Products only", note: "Close-ups that zoom out" },
          { id: "logo", label: "Logos only", note: "Uncovered tile by tile" },
        ],
      },
    ],
    themes: BRAND_THEMES,
    quickPicks: [
      { label: "👟 Sneakers", query: "category=sportswear" },
      { label: "🍔 Fast food", query: "category=fast-food" },
      { label: "🇯🇵 Japanese brands", query: "region=japan" },
      { label: "🇰🇷 Korean brands", query: "region=korea" },
      { label: "🌏 Southeast Asian brands", query: "region=sea" },
      { label: "🏀 NBA logos", query: "league=nba" },
      { label: "⚽ Bundesliga", query: "league=bundesliga" },
      { label: "⚽ MLS", query: "league=mls" },
      { label: "🚗 Car badges", query: "category=cars&clue=logo" },
      { label: "🍫 Sweet tooth", query: "category=snacks" },
      { label: "✈️ Airlines", query: "category=airlines" },
      { label: "🎮 Gaming", query: "category=gaming" },
      { label: "💎 Luxury", query: "category=luxury,watches" },
      { label: "🇺🇸 American brands", query: "region=america" },
      { label: "🇪🇺 European brands", query: "region=europe" },
      { label: "📱 Apps", query: "category=apps" },
    ],
    allLabel: "Every brand",
    caps: [
      { facet: "theme", max: 4 },
      { facet: "category", max: 2 },
    ],
    levelLabels: {
      easy: { note: "Global giants everyone knows" },
      hard: { label: "Brand nerd", note: "Regional and niche brands and teams" },
    },
    clue: {
      kind: "photo",
      reveal: "zoom",
      zoom: { from: 4, seconds: 24, steps: 4 },
      stepLabels: ["First look", "Second look", "Third look", "Full view"],
      kindFacet: "clue",
      noun: "brand",
      prompt: "Which brand?",
      placeholder: "Type the brand…",
      rule: "the brand or team name; nicknames like Coke or Man U work · small typos are forgiven",
    },
    tag: (f) => brandTag(f.category?.[0], f.league?.[0]),
    ranks: [
      [2000, "Brand oracle"],
      [1500, "Marketing exec"],
      [1000, "Shopaholic"],
      [500, "Window shopper"],
      [1, "Squinting at the label"],
      [0, "Generic everything"],
    ],
  },
};

export const GUESS_SLUGS = Object.keys(SETUPS) as GuessSlug[];

/** The clue noun in the plural: "faces", "countries". */
export const plural = (setup: GuessSetup) => (setup.clue.noun.endsWith("y") ? `${setup.clue.noun.slice(0, -1)}ies` : `${setup.clue.noun}s`);

export const setupFor = (slug: string): GuessSetup | null => (slug in SETUPS ? SETUPS[slug as GuessSlug] : null);

/** Sections on the way, shown on the hub. */
export const UPCOMING: { name: string; blurb: string }[] = [
  { name: "Guess the Anime", blurb: "Series and characters." },
];
