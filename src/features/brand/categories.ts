/*
 * Guess the Brand's filters (cj, 2026-12-02): six themes that open to their
 * categories, a region filter (Japanese, South Korean, American, European,
 * Southeast Asian), the league for sports teams, and whether the clue is a
 * product photo or a logo.
 *
 * No alcohol or tobacco brands. Logos and crests come only from Wikimedia
 * Commons (freely licensed or too simple to copyright); clubs without one
 * are left out.
 *
 * Pure data: imported by the browser, the server and the scripts.
 */

import type { FacetOption, ThemeSetup } from "../guess/setups.ts";

export type BrandCategory = FacetOption & {
  theme: string;
  /** One of it, for the tag a hint gives: "Sneaker brand", "Football club". */
  one: string;
};

export const BRAND_THEMES: Omit<ThemeSetup, "facet" | "values">[] = [
  { id: "food", label: "Food & drink", icon: "🥤" },
  { id: "fashion", label: "Fashion & beauty", icon: "👟" },
  { id: "tech", label: "Tech & gadgets", icon: "📱" },
  { id: "travel", label: "Cars & travel", icon: "🚗" },
  { id: "shops", label: "Shops & services", icon: "🛒" },
  { id: "teams", label: "Sports teams", icon: "🏆" },
];

export const BRAND_CATEGORIES: BrandCategory[] = [
  { id: "snacks", label: "Snacks & sweets", theme: "food", one: "Snack or sweets brand" },
  { id: "soft-drinks", label: "Soft drinks", theme: "food", one: "Drinks brand" },
  { id: "coffee", label: "Coffee & tea", theme: "food", one: "Coffee or tea brand" },
  { id: "fast-food", label: "Fast food", theme: "food", one: "Restaurant chain" },
  { id: "pantry", label: "Instant noodles & sauces", theme: "food", one: "Food brand" },

  { id: "sportswear", label: "Sportswear & sneakers", theme: "fashion", one: "Sportswear brand" },
  { id: "luxury", label: "Luxury", theme: "fashion", one: "Luxury brand" },
  { id: "high-street", label: "High street", theme: "fashion", one: "Fashion brand" },
  { id: "watches", label: "Watches", theme: "fashion", one: "Watch brand" },
  { id: "beauty", label: "Beauty & skincare", theme: "fashion", one: "Beauty brand" },

  { id: "computers", label: "Phones & computers", theme: "tech", one: "Tech brand" },
  { id: "gaming", label: "Gaming", theme: "tech", one: "Gaming brand" },
  { id: "apps", label: "Apps & websites", theme: "tech", one: "App or website" },
  { id: "electronics", label: "Home electronics", theme: "tech", one: "Electronics brand" },

  { id: "cars", label: "Cars", theme: "travel", one: "Car brand" },
  { id: "motorbikes", label: "Motorbikes", theme: "travel", one: "Motorbike brand" },
  { id: "airlines", label: "Airlines", theme: "travel", one: "Airline" },
  { id: "hotels", label: "Hotels", theme: "travel", one: "Hotel brand" },

  { id: "stores", label: "Supermarkets & stores", theme: "shops", one: "Shop" },
  { id: "banks", label: "Banks & payments", theme: "shops", one: "Bank or payment brand" },
  { id: "toys", label: "Toys", theme: "shops", one: "Toy brand" },
  { id: "household", label: "Household & cleaning", theme: "shops", one: "Household brand" },

  { id: "football", label: "Football clubs", theme: "teams", one: "Football club" },
  { id: "basketball", label: "NBA", theme: "teams", one: "Basketball team" },
  { id: "american-football", label: "NFL", theme: "teams", one: "American football team" },
  { id: "baseball-hockey", label: "Baseball & hockey", theme: "teams", one: "Baseball or hockey team" },
];

export const categoryOf = (id: string | undefined) => BRAND_CATEGORIES.find((c) => c.id === id);

/** Themes as the picker takes them: each opens to its categories. */
export const PICKER_THEMES: ThemeSetup[] = BRAND_THEMES.map((t) => ({
  ...t,
  facet: "category",
  values: BRAND_CATEGORIES.filter((c) => c.theme === t.id).map((c) => c.id),
}));

/** Where a brand or team comes from, as a filter only. Brands from elsewhere simply have none. */
export const BRAND_REGIONS: FacetOption[] = [
  { id: "japan", label: "Japanese" },
  { id: "korea", label: "South Korean" },
  { id: "america", label: "American", note: "US and Canada" },
  { id: "europe", label: "European" },
  { id: "sea", label: "Southeast Asian" },
];

/** Wikidata countries in each region. */
export const REGION_COUNTRIES: Record<string, string[]> = {
  japan: ["Q17"],
  korea: ["Q884"],
  america: ["Q30", "Q16"],
  // EU, EFTA, the UK and the rest of geographic Europe's usual brand homes.
  europe: [
    "Q145", "Q142", "Q183", "Q38", "Q29", "Q55", "Q31", "Q39", "Q34", "Q35", "Q20", "Q33", "Q40", "Q36", "Q213", "Q27", "Q45",
    "Q28", "Q218", "Q41", "Q32", "Q189", "Q347", "Q233", "Q191", "Q211", "Q37", "Q214", "Q215", "Q224", "Q403", "Q225", "Q221",
    "Q219", "Q229", "Q235", "Q212",
  ],
  sea: ["Q334", "Q833", "Q869", "Q252", "Q928", "Q881", "Q836", "Q424", "Q819", "Q921", "Q574"],
};

export function regionOf(countries: string[]): string[] {
  return Object.entries(REGION_COUNTRIES)
    .filter(([, qids]) => countries.some((c) => qids.includes(c)))
    .map(([id]) => id);
}

/** Leagues whose teams come in, with their category. Ids checked against their English labels by the importer. */
export const LEAGUES: { qid: string; label: string; id: string; category: string }[] = [
  { qid: "Q9448", label: "Premier League", id: "premier-league", category: "football" },
  { qid: "Q324867", label: "La Liga", id: "la-liga", category: "football" },
  { qid: "Q15804", label: "Serie A", id: "serie-a", category: "football" },
  { qid: "Q82595", label: "Bundesliga", id: "bundesliga", category: "football" },
  { qid: "Q13394", label: "Ligue 1", id: "ligue-1", category: "football" },
  { qid: "Q167541", label: "Eredivisie", id: "eredivisie", category: "football" },
  { qid: "Q182994", label: "Primeira Liga", id: "primeira-liga", category: "football" },
  { qid: "Q18543", label: "Major League Soccer", id: "mls", category: "football" },
  { qid: "Q276445", label: "J1 League", id: "j-league", category: "football" },
  { qid: "Q2386334", label: "K League 1", id: "k-league", category: "football" },
  { qid: "Q285473", label: "Singapore Premier League", id: "singapore", category: "football" },
  { qid: "Q219586", label: "A-League Men", id: "a-league", category: "football" },
  { qid: "Q155223", label: "National Basketball Association", id: "nba", category: "basketball" },
  { qid: "Q1215884", label: "National Football League", id: "nfl", category: "american-football" },
  { qid: "Q1163715", label: "Major League Baseball", id: "mlb", category: "baseball-hockey" },
  { qid: "Q1215892", label: "National Hockey League", id: "nhl", category: "baseball-hockey" },
  { qid: "Q1146127", label: "Nippon Professional Baseball", id: "npb", category: "baseball-hockey" },
  { qid: "Q625168", label: "KBO League", id: "kbo", category: "baseball-hockey" },
];

export const LEAGUE_OPTIONS: FacetOption[] = [
  { id: "premier-league", label: "Premier League" },
  { id: "la-liga", label: "La Liga" },
  { id: "serie-a", label: "Serie A" },
  { id: "bundesliga", label: "Bundesliga" },
  { id: "ligue-1", label: "Ligue 1" },
  { id: "eredivisie", label: "Eredivisie" },
  { id: "primeira-liga", label: "Primeira Liga" },
  { id: "mls", label: "MLS" },
  { id: "j-league", label: "J.League" },
  { id: "k-league", label: "K League" },
  { id: "singapore", label: "Singapore Premier League" },
  { id: "a-league", label: "A-League" },
  { id: "nba", label: "NBA" },
  { id: "nfl", label: "NFL" },
  { id: "mlb", label: "MLB" },
  { id: "nhl", label: "NHL" },
  { id: "npb", label: "Japanese baseball" },
  { id: "kbo", label: "Korean baseball" },
];

/** The tag a hint gives and the reveal shows: "Football club · Serie A", "Sneaker brand". */
export function brandTag(category: string | undefined, league: string | undefined): string {
  const one = categoryOf(category)?.one ?? "Brand";
  const l = LEAGUE_OPTIONS.find((x) => x.id === league)?.label;
  return l && category === "football" ? `${one} · ${l}` : one;
}
