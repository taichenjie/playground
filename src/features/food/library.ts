/*
 * Guess the Food on the shared Guess engine: loads the imported foods
 * (src/features/food/foods.json) and their photos (photos.json, the photo
 * builder's output plus any review decisions) into the "foods" section of
 * the Guess database.
 *
 * No "server-only" here so the command-line scripts can use it too; only
 * server.ts and the scripts import it.
 */

import { getMeta, retireMissing, setMeta, setQuality, upsertAnswer, upsertClue, type Db } from "../../lib/guess/db.ts";
import type { Facets } from "../../lib/guess/filters.ts";
import { priorRating } from "../../lib/guess/rating.ts";
import { hash, type Credit } from "../guess/logic.ts";
import { categoryOf } from "./categories.ts";

export const SECTION = "foods";
/** Bump when the way the import or photos.json maps into the database changes, to force a re-sync. */
const SYNC_RULES = "1: first version";

/** A food as scripts/import-foods.ts writes it. */
export type ImportedFood = {
  /** Wikidata item. */
  qid: string;
  /** The answer: its English name. */
  name: string;
  /** Other accepted answers: English aliases, names in other languages, the plural or singular. */
  aliases: string[];
  /** Category id (categories.ts). */
  category: string;
  /** Cuisine filter tags (categories.ts CUISINES). Never shown to a player. */
  cuisine: string[];
  /** Wikidata sitelinks: roughly how many language Wikipedias write about it. */
  fame: number;
  /** Its pictures on Wikidata (P18), where the photo builder looks first. */
  images: string[];
  /** Its Commons category, where the photo builder looks for more. */
  commons?: string;
};

/** A photo as stored in photos.json. */
export type FoodPhoto = {
  /** The first 10 hex characters of the stored image's SHA-256: neutral, and new for a replaced image. */
  id: string;
  /** The food's Wikidata id. */
  food: string;
  /** Storage key, e.g. "foods/3f9a0c1b2d.webp": served from public/ locally or from R2. */
  image: string;
  /** The Commons file it was made from. */
  file: string;
  credit: Credit;
  width: number;
  height: number;
  /** The automatic photo checks (src/lib/guess/quality.ts, plus "a person is the subject"). */
  checks: { passed: boolean; failures: string[] };
  /** A person's decision. "unreviewed": the checks decide. */
  status: "unreviewed" | "allowed" | "rejected";
};

export const answerIdFor = (qid: string) => `food-${qid}`;

/**
 * How well known a food is, from its sitelinks: "everyday" (sushi, mango;
 * Easy), "common" (the rest of Normal and the Daily Ten) or "rare" (only in
 * Food nerd).
 */
export const EVERYDAY_FAME = 40;
export const COMMON_FAME = 15;
export const tierOf = (fame: number) => (fame >= EVERYDAY_FAME ? "everyday" : fame >= COMMON_FAME ? "common" : "rare");

/** A food's filter tags. Cuisine is a filter only: the tag players see comes from the category (see foodTag). */
export const facetsOf = (f: ImportedFood): Facets => ({
  category: [f.category],
  theme: [categoryOf(f.category)?.theme ?? "dishes"],
  cuisine: f.cuisine,
  tier: [tierOf(f.fame)],
});

/** A photo's starting difficulty, from its food's fame rank in the library (the best known start easiest). */
export function priors(foods: ImportedFood[]): Map<string, number> {
  const sorted = [...foods].sort((a, b) => a.fame - b.fame || a.qid.localeCompare(b.qid));
  return new Map(sorted.map((f, i) => [f.qid, priorRating(sorted.length > 1 ? i / (sorted.length - 1) : 0.5)]));
}

/**
 * Copies the foods and their photos into the database when either has
 * changed since the last sync. Ratings, plays and reports already in the
 * database are kept.
 */
export function syncFoods(db: Db, foods: ImportedFood[], photos: FoodPhoto[], force = false): boolean {
  const version = String(hash(SYNC_RULES + JSON.stringify(foods) + JSON.stringify(photos)));
  if (!force && getMeta(db, "foods:source") === version) return false;
  const byQid = new Map(foods.map((f) => [f.qid, f]));
  const prior = priors(foods);
  db.exec("BEGIN");
  try {
    for (const f of foods) upsertAnswer(db, { id: answerIdFor(f.qid), section: SECTION, name: f.name, aliases: f.aliases, fame: f.fame, facets: facetsOf(f) });
    for (const p of photos) {
      const f = byQid.get(p.food);
      if (!f) continue;
      upsertClue(db, {
        id: p.id,
        answerId: answerIdFor(f.qid),
        media: p.image,
        credit: p.credit,
        width: p.width,
        height: p.height,
        prior: prior.get(f.qid)!,
        reviewed: p.status === "allowed" ? "approved" : p.status === "rejected" ? "rejected" : null,
      });
      setQuality(db, p.id, p.checks, p.checks.passed);
    }
    // Photos taken out of photos.json leave play.
    const keep = new Set(photos.map((p) => p.id));
    const stale = db.prepare("SELECT c.id FROM clues c JOIN answers a ON a.id = c.answer_id WHERE a.section = ? AND c.status != 'rejected'").all(SECTION) as { id: string }[];
    const drop = db.prepare("UPDATE clues SET status = 'rejected' WHERE id = ?");
    for (const r of stale) if (!keep.has(r.id)) drop.run(r.id);
    retireMissing(db, SECTION, foods.map((f) => answerIdFor(f.qid)));
    setMeta(db, "foods:source", version);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return true;
}
