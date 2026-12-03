/*
 * Starting levels (Easy, Medium, Hard) and region tags for every Guess
 * topic, in one place so the rules are easy to compare and tune. Each
 * topic's library.ts calls these when it loads its pictures into the
 * database; a hand check in levels.json then wins over them.
 *
 * "Fame" is the number of language Wikipedias with an article on the
 * answer. The cut points were set on 2026-12-03 so about one in ten of each
 * topic's answers starts Easy (see guess-plan/difficulty-data.md).
 *
 * Pure: imported by the libraries, the server and the scripts.
 */

import { CONTINENT_REACH, levelByFame, shiftLevel, withOverride, type LevelOverride, type PictureLevel, type Reach, type Tags } from "../../lib/guess/levels.ts";

export type { LevelOverride, PictureLevel, Reach, Tags };

/* ---------- Faces ---------- */

/**
 * People's level comes from how often their English Wikipedia article is
 * read: average daily views over the last 60 days (views.json, from
 * `npm run views`). That tracks who is famous now; the number of language
 * Wikipedias (fame) overrates historical figures. 5,000+ a day is Easy, and
 * so is 2,000+ for someone in 100+ language Wikipedias (English views
 * undercount stars known mostly outside the English-speaking world, like
 * Usain Bolt or Rafael Nadal). 400+ a day is Medium. Without views (no
 * English article, or not fetched yet), fame decides: 100+ Wikipedias Easy,
 * 50+ Medium. Checked 2026-12-03 on the full library: about 490 Easy, 1,700
 * Medium of 3,365.
 */
export const FACE_VIEW_CUTS = { easy: 5000, medium: 400 };
/** The lower Easy bar for people known in many languages: 2,000+ views a day and 100+ language Wikipedias. */
export const FACE_WIDE_EASY = { views: 2000, fame: 100 };
export const FACE_CUTS = { easy: 100, medium: 50 };
/** People in fewer than this many language Wikipedias are tagged with their home region instead of Global (spread, not views, says where someone is known). */
export const FACE_GLOBAL_FAME = 40;

/** A person's home region: from their country's continent, else from the old region tag. */
export function faceHome(face: { country?: string | null; region?: string }, continentOf: (iso: string) => string | undefined): Reach {
  const continent = face.country ? continentOf(face.country.toUpperCase()) : undefined;
  if (continent && CONTINENT_REACH[continent]) return CONTINENT_REACH[continent];
  const byRegion: Record<string, Reach> = { korea: "asia", asia: "asia", europe: "europe", latam: "americas", africa: "africa" };
  return byRegion[face.region ?? ""] ?? "global";
}

export const faceTags = (face: { fame: number; country?: string | null; region?: string }, continentOf: (iso: string) => string | undefined, views?: number): Tags => ({
  level: !views
    ? levelByFame(face.fame, FACE_CUTS)
    : views >= FACE_WIDE_EASY.views && face.fame >= FACE_WIDE_EASY.fame
      ? "easy"
      : levelByFame(views, FACE_VIEW_CUTS),
  reach: face.fame >= FACE_GLOBAL_FAME ? "global" : faceHome(face, continentOf),
});

/* ---------- Country ---------- */

/** Countries nearly everyone can name from a flag or landmark: Easy. The rest of the 50 well-known are Medium, the others Hard. */
export const EASY_COUNTRIES = new Set(["US", "CA", "MX", "BR", "AR", "GB", "FR", "ES", "IT", "DE", "NL", "GR", "RU", "TR", "EG", "IN", "CN", "JP", "KR", "AU"]);

export const countryLevel = (iso: string, known: boolean): PictureLevel => (EASY_COUNTRIES.has(iso) ? "easy" : known ? "medium" : "hard");

/** How much harder a kind of photo is than the country itself: a flag shows it plainly, a street scene barely. */
export const KIND_SHIFT: Record<string, number> = { flag: 0, map: 0, money: 0, landmark: 0, food: 1, culture: 1, street: 2, nature: 2 };

/** The only kinds of country photo the Daily may use (no random street scenes). */
export const DAILY_COUNTRY_KINDS = ["landmark", "flag", "map"];

/** A country photo: its country's level made harder by the photo's kind. The 50 well-known countries are Global; the rest are tagged with their continent. */
export const countryPhotoTags = (c: { id: string; known: boolean; continent: string }, kind: string): Tags => ({
  level: shiftLevel(countryLevel(c.id, c.known), KIND_SHIFT[kind] ?? 1),
  reach: c.known ? "global" : (CONTINENT_REACH[c.continent] ?? "global"),
});

/* ---------- Object ---------- */

/**
 * Objects have no fame score. Each category lists its everyday things most
 * familiar first, so the first few everyday things of each category are
 * Easy, the other everyday things Medium and the odd ones Hard.
 */
export const EASY_OBJECTS_PER_CATEGORY = 8;

export function objectTags(objects: { id: string; categories: string[]; tier: "everyday" | "odd" }[]): Map<string, Tags> {
  const counted = new Map<string, number>();
  const out = new Map<string, Tags>();
  for (const o of objects) {
    const home = o.categories[0];
    let level: PictureLevel = "hard";
    if (o.tier === "everyday") {
      const n = counted.get(home) ?? 0;
      counted.set(home, n + 1);
      level = n < EASY_OBJECTS_PER_CATEGORY ? "easy" : "medium";
    }
    // Things from an Asian home are best known in Asia; everything else is everywhere.
    out.set(o.id, { level, reach: home === "asian" ? "asia" : "global" });
  }
  return out;
}

/* ---------- Animal ---------- */

export const ANIMAL_CUTS = { easy: 85, medium: 35 };
export const ANIMAL_GLOBAL_FAME = 30;
const ANIMAL_REACH: Record<string, Reach> = { af: "africa", as: "asia", eu: "europe", na: "americas", sa: "americas", au: "oceania" };
const EVERYWHERE = ["pets", "farm", "dog-breeds", "cat-breeds"];

/** An animal photo: by fame, a baby one step harder. Well-known animals, pets and farm animals are Global; the rest take the region they live in. */
export function animalTags(a: { fame: number; category: string; regions: string[] }, kind: string): Tags {
  const level = shiftLevel(levelByFame(a.fame, ANIMAL_CUTS), kind === "baby" ? 1 : 0);
  if (a.fame >= ANIMAL_GLOBAL_FAME || EVERYWHERE.includes(a.category)) return { level, reach: "global" };
  const homes = [...new Set(a.regions.flatMap((r) => ANIMAL_REACH[r] ?? []))];
  return { level, reach: homes.length === 1 ? homes[0] : "global" };
}

/* ---------- Food ---------- */

export const FOOD_CUTS = { easy: 60, medium: 25 };
export const FOOD_GLOBAL_FAME = 20;
const CUISINE_REACH: Record<string, Reach> = {
  italian: "europe",
  european: "europe",
  british: "europe",
  japanese: "asia",
  asian: "asia",
  korean: "asia",
  chinese: "asia",
  "southeast-asian": "asia",
  vietnamese: "asia",
  indian: "asia",
  thai: "asia",
  american: "americas",
  mexican: "americas",
};

/** A food: by fame. Well-known food, and food with no single cuisine (fruit, spices), is Global; the rest take their cuisine's region. */
export function foodTags(f: { fame: number; cuisine: string[] }): Tags {
  const level = levelByFame(f.fame, FOOD_CUTS);
  const homes = [...new Set(f.cuisine.flatMap((c) => CUISINE_REACH[c] ?? []))];
  return { level, reach: f.fame >= FOOD_GLOBAL_FAME || homes.length !== 1 ? "global" : homes[0] };
}

/* ---------- Brand ---------- */

export const BRAND_CUTS = { easy: 70, medium: 30 };
export const BRAND_GLOBAL_FAME = 25;
const BRAND_REACH: Record<string, Reach> = { europe: "europe", america: "americas", japan: "asia", korea: "asia", sea: "asia" };

/** A brand or team: by fame. Well-known brands are Global; the rest take their home region. */
export function brandTags(b: { fame: number; regions: string[] }): Tags {
  const level = levelByFame(b.fame, BRAND_CUTS);
  const homes = [...new Set(b.regions.flatMap((r) => BRAND_REACH[r] ?? []))];
  return { level, reach: b.fame >= BRAND_GLOBAL_FAME || homes.length !== 1 ? "global" : homes[0] };
}

/* ---------- Hand checks ---------- */

/** Hand checks by answer id (levels.json): they apply to every picture of that answer. */
export type LevelOverrides = Record<string, LevelOverride>;

export const tagsFor = (row: { answerId: string; level: PictureLevel; reach: Reach }, overrides: LevelOverrides): Tags =>
  withOverride({ level: row.level, reach: row.reach }, overrides[row.answerId]);
