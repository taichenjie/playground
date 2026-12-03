/*
 * Guess the Animal on the shared Guess engine: loads animals.json (the
 * roster as found on Wikidata) and photos.json (the photo builder's output
 * and any review decisions) into the "animals" section of the Guess database.
 *
 * No "server-only" here so the command-line scripts can use it too; only
 * server.ts and the scripts import it.
 */

import { getMeta, retireMissing, setMeta, setQuality, upsertAnswer, upsertClue, type Db } from "../../lib/guess/db.ts";
import { famePercentiles, priorRating } from "../../lib/guess/rating.ts";
import { hash } from "../guess/logic.ts";
import { animalTags } from "../guess/levels.ts";
import { easinessFor, facetsOf, type Animal, type AnimalPhoto } from "./logic.ts";

export const SECTION = "animals";
/** Bump when the way the lists map into the database changes, to force a re-sync. */
const SYNC_RULES = "2: picture levels and region tags";

/**
 * Copies the animals and their photos into the database when either list has
 * changed since the last sync. Ratings, plays and reports already in the
 * database are kept.
 */
export function syncAnimals(db: Db, animals: Animal[], photos: AnimalPhoto[], force = false): boolean {
  const version = String(hash(SYNC_RULES + JSON.stringify(animals) + JSON.stringify(photos)));
  if (!force && getMeta(db, "animals:source") === version) return false;
  const percentile = new Map(famePercentiles(animals.map((a) => a.fame)).map((p, i) => [animals[i].id, p]));
  const byId = new Map(animals.map((a) => [a.id, a]));
  const known = new Set(byId.keys());
  db.exec("BEGIN");
  try {
    for (const a of animals) {
      upsertAnswer(db, { id: a.id, section: SECTION, name: a.name, aliases: a.aliases, fame: a.fame, facets: facetsOf(a) });
    }
    for (const p of photos) {
      if (!known.has(p.animal)) continue;
      upsertClue(db, {
        id: p.id,
        answerId: p.animal,
        kind: p.kind,
        media: p.image,
        credit: p.credit,
        width: p.width,
        height: p.height,
        focus: p.focus,
        ...animalTags(byId.get(p.animal)!, p.kind),
        prior: priorRating(easinessFor(percentile.get(p.animal) ?? 0.5, p.kind)),
        reviewed: p.status === "allowed" ? "approved" : p.status === "rejected" ? "rejected" : null,
      });
      setQuality(db, p.id, p.checks, p.checks.passed);
    }
    // Photos taken out of photos.json leave play.
    const keep = new Set(photos.map((p) => p.id));
    const stale = db.prepare("SELECT c.id FROM clues c JOIN answers a ON a.id = c.answer_id WHERE a.section = ? AND c.status != 'rejected'").all(SECTION) as { id: string }[];
    const drop = db.prepare("UPDATE clues SET status = 'rejected' WHERE id = ?");
    for (const r of stale) if (!keep.has(r.id)) drop.run(r.id);
    retireMissing(db, SECTION, [...known]);
    setMeta(db, "animals:source", version);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return true;
}
