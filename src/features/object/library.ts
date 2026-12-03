/*
 * Guess the Object on the shared Guess engine: loads the object list and
 * photos.json (the photo builder's output and any review decisions) into
 * the "objects" section of the Guess database.
 *
 * No "server-only" here so the command-line scripts can use it too; only
 * server.ts and the scripts import it.
 */

import { getMeta, retireMissing, setMeta, setQuality, upsertAnswer, upsertClue, type Db } from "../../lib/guess/db.ts";
import type { Facets } from "../../lib/guess/filters.ts";
import { priorRating } from "../../lib/guess/rating.ts";
import { hash, type Credit } from "../guess/logic.ts";
import { objectTags } from "../guess/levels.ts";
import { OBJECTS, type GuessObject } from "./objects.ts";

export const SECTION = "objects";
/** Bump when the way photos.json maps into the database changes, to force a re-sync. */
const SYNC_RULES = "2: picture levels and region tags";

/** A photo as stored in photos.json. */
export type ObjectPhoto = {
  /** The first 10 hex characters of the stored image's SHA-256: neutral, and new for a replaced image. */
  id: string;
  /** The object's id (see objects.ts). */
  object: string;
  /** Storage key, e.g. "objects/3f9a0c1b2d.webp": served from public/ locally or from R2. */
  image: string;
  /** The Commons file it was made from. */
  file: string;
  credit: Credit;
  width: number;
  height: number;
  /**
   * Where the zoom starts, [x, y] as fractions of the photo: the most
   * detailed part of the object, found by the builder. Never the answer.
   */
  focus: [number, number];
  /** The automatic photo checks (src/lib/guess/quality.ts, plus "a person is the subject"). */
  checks: { passed: boolean; failures: string[] };
  /** A person's decision. "unreviewed": the checks decide. */
  status: "unreviewed" | "allowed" | "rejected";
};

export const answerIdFor = (objectId: string) => `object-${objectId}`;

/** An object's filter tags: its categories. Its level and region tag are the photo's (see objectTags). */
export const facetsOf = (o: GuessObject): Facets => ({ category: o.categories });

/** A photo's starting difficulty before players teach it: everyday things are easier. On rating.ts's scale, as a "fame" percentile. */
export const priorFor = (o: GuessObject) => priorRating(o.tier === "everyday" ? 0.7 : 0.3);

/**
 * Copies the object list and photos.json into the database when either has
 * changed since the last sync. Ratings, plays and reports already in the
 * database are kept.
 */
export function syncObjects(db: Db, photos: ObjectPhoto[], force = false): boolean {
  const version = String(hash(SYNC_RULES + JSON.stringify(OBJECTS) + JSON.stringify(photos)));
  if (!force && getMeta(db, "objects:source") === version) return false;
  const byId = new Map(OBJECTS.map((o) => [o.id, o]));
  const tags = objectTags(OBJECTS);
  db.exec("BEGIN");
  try {
    for (const o of OBJECTS) {
      upsertAnswer(db, { id: answerIdFor(o.id), section: SECTION, name: o.name, aliases: o.aliases, fame: o.tier === "everyday" ? 2 : 1, facets: facetsOf(o) });
    }
    for (const p of photos) {
      const o = byId.get(p.object);
      if (!o) continue;
      upsertClue(db, {
        id: p.id,
        answerId: answerIdFor(o.id),
        media: p.image,
        credit: p.credit,
        width: p.width,
        height: p.height,
        focus: p.focus,
        ...tags.get(o.id)!,
        prior: priorFor(o),
        reviewed: p.status === "allowed" ? "approved" : p.status === "rejected" ? "rejected" : null,
      });
      setQuality(db, p.id, p.checks, p.checks.passed);
    }
    // Photos taken out of photos.json leave play.
    const keep = new Set(photos.map((p) => p.id));
    const stale = db.prepare("SELECT c.id FROM clues c JOIN answers a ON a.id = c.answer_id WHERE a.section = ? AND c.status != 'rejected'").all(SECTION) as { id: string }[];
    const drop = db.prepare("UPDATE clues SET status = 'rejected' WHERE id = ?");
    for (const r of stale) if (!keep.has(r.id)) drop.run(r.id);
    retireMissing(db, SECTION, OBJECTS.map((o) => answerIdFor(o.id)));
    setMeta(db, "objects:source", version);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return true;
}
