/*
 * Picture levels and region tags, shared by every Guess topic. Pure.
 *
 * Every picture carries two tags:
 *   level  Easy, Medium or Hard: how many people could name it.
 *   reach  where it's known: "global" (known around the world) or the one
 *          region it's mostly known in (a K-pop idol is "asia", a regional
 *          supermarket "europe"). The Daily uses global pictures only;
 *          free play leans to global pictures plus the player's own region.
 *
 * Each topic works out its starting tags from what it already knows (fame,
 * cuisine, photo kind; see each topic's library.ts), and a person's hand
 * check can override them (src/features/guess/levels.json).
 */

export const PICTURE_LEVELS = ["easy", "medium", "hard"] as const;
export type PictureLevel = (typeof PICTURE_LEVELS)[number];

export const REACHES = ["global", "americas", "europe", "asia", "africa", "oceania"] as const;
export type Reach = (typeof REACHES)[number];

export const LEVEL_LABEL: Record<PictureLevel, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
export const REACH_LABEL: Record<Reach, string> = {
  global: "Global",
  americas: "Americas",
  europe: "Europe",
  asia: "Asia",
  africa: "Africa",
  oceania: "Oceania",
};

export type Tags = { level: PictureLevel; reach: Reach };

export const isLevel = (v: unknown): v is PictureLevel => PICTURE_LEVELS.includes(v as PictureLevel);
export const isReach = (v: unknown): v is Reach => REACHES.includes(v as Reach);

/** A level from a fame score (Wikipedia language editions): at least `easy` is Easy, at least `medium` Medium. */
export const levelByFame = (fame: number, cuts: { easy: number; medium: number }): PictureLevel =>
  fame >= cuts.easy ? "easy" : fame >= cuts.medium ? "medium" : "hard";

/** A level moved `by` steps harder (or easier, if negative), staying within Easy to Hard. */
export function shiftLevel(level: PictureLevel, by: number): PictureLevel {
  const i = Math.min(PICTURE_LEVELS.length - 1, Math.max(0, PICTURE_LEVELS.indexOf(level) + by));
  return PICTURE_LEVELS[i];
}

/** A hand check: any tag it sets wins over the automatic one. `checked` marks it as looked at, even if nothing changed. */
export type LevelOverride = { level?: PictureLevel; reach?: Reach; checked?: boolean };

export const withOverride = (tags: Tags, o: LevelOverride | undefined): Tags => ({
  level: o?.level && isLevel(o.level) ? o.level : tags.level,
  reach: o?.reach && isReach(o.reach) ? o.reach : tags.reach,
});

/** Continents (as Guess the Country names them) to region tags. */
export const CONTINENT_REACH: Record<string, Reach> = {
  europe: "europe",
  asia: "asia",
  africa: "africa",
  "north-america": "americas",
  "south-america": "americas",
  oceania: "oceania",
};

/**
 * The player's home region from their browser's time zone
 * ("Europe/London" is Europe), or null when it can't tell (UTC and the like).
 * Nothing is asked or stored: it only steers which regional pictures turn up.
 */
export function homeFromTimeZone(tz: string | undefined | null): Exclude<Reach, "global"> | null {
  const zone = String(tz ?? "");
  const area = zone.split("/")[0];
  if (area === "America") return "americas";
  if (area === "Europe") return "europe";
  if (area === "Asia") return "asia";
  if (area === "Africa") return "africa";
  if (area === "Australia" || area === "Pacific") return zone === "Pacific/Honolulu" ? "americas" : "oceania";
  if (area === "Atlantic") return /Azores|Canary|Faroe|Madeira|Reykjavik/.test(zone) ? "europe" : /Cape_Verde|St_Helena/.test(zone) ? "africa" : "americas";
  if (area === "Indian") return /Antananarivo|Comoro|Mayotte|Mauritius|Reunion|Mahe/.test(zone) ? "africa" : "asia";
  return null;
}

/** A round or menu query with the player's home region added (see homeFromTimeZone), for the server's lean to it. */
export function withHome(query: string, tz: string | undefined | null): string {
  const home = homeFromTimeZone(tz);
  return home ? `${query}${query ? "&" : ""}home=${home}` : query;
}

/** The browser's time zone, if it says. */
export const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
};
