/*
 * Guess the Country on the shared Guess engine: loads the country list and
 * photos.json (the photo builder's output and any review decisions) into the
 * "countries" section of the Guess database.
 *
 * No "server-only" here so the command-line scripts can use it too; only
 * server.ts and the scripts import it.
 */

import { getMeta, retireMissing, setMeta, setQuality, upsertAnswer, upsertClue, type Db } from "../../lib/guess/db.ts";
import type { Facets } from "../../lib/guess/filters.ts";
import { priorRating } from "../../lib/guess/rating.ts";
import { hash, type Credit } from "../guess/logic.ts";
import { countryPhotoTags } from "../guess/levels.ts";
import { COUNTRIES, type Country } from "./countries.ts";

export const SECTION = "countries";
/** Bump when the way photos.json maps into the database changes, to force a re-sync. */
const SYNC_RULES = "2: picture levels and region tags";

/**
 * What a photo shows. A round's ladder takes one photo per step, hardest
 * first (see the Country setup in src/features/guess/setups.ts):
 * street or nature, then food or culture, then a landmark, then a flag,
 * map or banknote.
 */
export const PHOTO_KINDS = ["street", "nature", "food", "culture", "landmark", "flag", "map", "money"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

/** A photo as stored in photos.json. */
export type CountryPhoto = {
  /** The first 10 hex characters of the stored image's SHA-256: neutral, and new for a replaced image. */
  id: string;
  /** The country's ISO code (see countries.ts). */
  country: string;
  kind: PhotoKind;
  /** Storage key, e.g. "countries/3f9a0c1b2d.webp": served from public/ locally or from R2. */
  image: string;
  /** What it shows ("Himeji Castle"), for reviewers. Never sent to a player before the answer. */
  subject: string;
  /** The Wikidata item it came from, if any. */
  qid?: string;
  /** The Commons file it was made from. */
  file: string;
  credit: Credit;
  width: number;
  height: number;
  /** The automatic photo checks (src/lib/guess/quality.ts, plus "a person is the subject" for crowds and costumes). */
  checks: { passed: boolean; failures: string[] };
  /** A person's decision. "unreviewed": the checks decide. */
  status: "unreviewed" | "allowed" | "rejected";
};

export const answerIdFor = (iso: string) => `country-${iso.toLowerCase()}`;

/** A country's filter tags: its continent. Its photos' levels and region tags come from countryPhotoTags. */
export const facetsOf = (c: Country): Facets => ({ continent: [c.continent] });

/**
 * A photo's starting difficulty, before players teach it: how revealing its
 * kind usually is (a street scene is hard, a flag easy), nudged easier for
 * well-known countries. On rating.ts's scale, as a "fame" percentile.
 */
const EASINESS: Record<PhotoKind, number> = { street: 0.15, nature: 0.2, food: 0.35, culture: 0.35, landmark: 0.55, money: 0.7, map: 0.8, flag: 0.9 };
export const priorFor = (kind: PhotoKind, known: boolean) => priorRating(EASINESS[kind] + (known ? 0.1 : -0.1));

/**
 * Copies the country list and photos.json into the database when either has
 * changed since the last sync. Ratings, plays and reports already in the
 * database are kept.
 */
export function syncCountries(db: Db, photos: CountryPhoto[], force = false): boolean {
  const version = String(hash(SYNC_RULES + JSON.stringify(COUNTRIES) + JSON.stringify(photos)));
  if (!force && getMeta(db, "countries:source") === version) return false;
  const byId = new Map(COUNTRIES.map((c) => [c.id, c]));
  db.exec("BEGIN");
  try {
    for (const c of COUNTRIES) {
      upsertAnswer(db, { id: answerIdFor(c.id), section: SECTION, name: c.name, aliases: c.aliases, fame: c.known ? 2 : 1, facets: facetsOf(c) });
    }
    for (const p of photos) {
      const c = byId.get(p.country);
      if (!c) continue;
      upsertClue(db, {
        id: p.id,
        answerId: answerIdFor(c.id),
        kind: p.kind,
        media: p.image,
        credit: p.credit,
        width: p.width,
        height: p.height,
        ...countryPhotoTags(c, p.kind),
        prior: priorFor(p.kind, c.known),
        reviewed: p.status === "allowed" ? "approved" : p.status === "rejected" ? "rejected" : null,
      });
      setQuality(db, p.id, p.checks, p.checks.passed);
    }
    // Photos taken out of photos.json leave play.
    const keep = new Set(photos.map((p) => p.id));
    const stale = db.prepare("SELECT c.id FROM clues c JOIN answers a ON a.id = c.answer_id WHERE a.section = ? AND c.status != 'rejected'").all(SECTION) as { id: string }[];
    const drop = db.prepare("UPDATE clues SET status = 'rejected' WHERE id = ?");
    for (const r of stale) if (!keep.has(r.id)) drop.run(r.id);
    retireMissing(db, SECTION, COUNTRIES.map((c) => answerIdFor(c.id)));
    setMeta(db, "countries:source", version);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return true;
}
