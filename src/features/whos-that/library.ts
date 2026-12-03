/*
 * Who's That? on the shared Guess engine: loads faces.json (the photo
 * builder's output and the review decisions) into the "people" section of
 * the Guess database, and turns database rows back into faces.
 *
 * No "server-only" here so the command-line scripts can use it too; only
 * server.ts and the scripts import it.
 */

import { famePercentiles, priorRating } from "../../lib/guess/rating.ts";
import { getMeta, retireMissing, setMeta, upsertAnswer, upsertClue, type ClueRow, type Db } from "../../lib/guess/db.ts";
import { faceTags } from "../guess/levels.ts";
import { countryById } from "../country/countries.ts";
import { hash, nameCounts, singleNames, words, type Category, type Face, type NameCounts, type Region } from "./logic.ts";
import { LEGEND_BORN } from "../guess/setups.ts";
import type { Facets } from "../../lib/guess/filters.ts";
import { NICKNAMES } from "./nicknames.ts";

export const SECTION = "people";
/** Bump when the way faces.json maps into the database changes, to force a re-sync. */
const SYNC_RULES = "6: picture levels and region tags";

/** A face as stored in faces.json. `status` is a person's decision; see scripts/build-faces.ts. */
export type StoredFace = Face & { qid: string; status: "unreviewed" | "allowed" | "rejected" };

/**
 * Accepted answers for a face: Wikidata aliases, listed nicknames, and the
 * first name or surname alone where the one-name rule allows it (see
 * singleNames). Other one-word aliases that are just part of the full name
 * ("Woods" from Wikidata) are dropped, so the rule alone decides those.
 */
export function answersOf(f: StoredFace, library: StoredFace[] | NameCounts): string[] {
  const full = words(f.name);
  const kept = f.aliases.filter((a) => {
    const w = words(a);
    return !(full.length >= 2 && w.length === 1 && full.includes(w[0]));
  });
  return [...new Set([...kept, ...singleNames(f, library), ...(NICKNAMES[f.name] ?? [])])];
}

/**
 * A face's filter tags. Besides what faces.json says directly: `era`
 * (legends or now, from the birth year) and the Wikidata tags (team,
 * league, position, decade, group, genre, gender; see tags.ts). Its level
 * and region tag are the photo's (see faceTags).
 */
export function facetsOf(f: Face): Facets {
  return {
    ...f.tags,
    category: [f.category],
    region: [f.region],
    country: f.country ? [f.country] : [],
    korean: [f.korean ? "yes" : "no"],
    sport: f.sport ? [f.sport] : [],
    born: f.born ? [String(f.born)] : [],
    era: f.born ? [f.born <= LEGEND_BORN ? "legends" : "now"] : [],
  };
}

/** A clue's id is its photo's file name, so a replaced photo gets a fresh rating. */
export const clueIdFor = (image: string) => image.replace(/^.*\//, "").replace(/\.\w+$/, "");

/**
 * Copies faces.json into the database when it has changed since the last
 * sync. Ratings, plays and quality results already in the database are kept.
 */
/** The source version of each face list, worked out once per list (hashing thousands of faces on every request adds up). */
const versions = new WeakMap<StoredFace[], string>();

/**
 * Fame percentiles within each category, so the least known athlete starts
 * hard among athletes even if athletes as a whole have more Wikipedia articles.
 */
function famePercentilesByCategory(faces: StoredFace[]): number[] {
  const out = new Array<number>(faces.length);
  for (const c of new Set(faces.map((f) => f.category))) {
    const idx = faces.flatMap((f, i) => (f.category === c ? [i] : []));
    const pct = famePercentiles(idx.map((i) => faces[i].fame));
    idx.forEach((i, k) => (out[i] = pct[k]));
  }
  return out;
}

const continentOf = (iso: string) => countryById(iso)?.continent;

/** The views list's version, worked out once per list. */
const viewVersions = new WeakMap<object, string>();
function viewsVersion(views: Record<string, number>) {
  let v = viewVersions.get(views);
  if (!v) viewVersions.set(views, (v = String(hash(JSON.stringify(views)))));
  return v;
}

/**
 * `views`: each person's daily English Wikipedia views by Wikidata id
 * (src/features/guess/views.json), which set their level (see faceTags).
 */
export function syncFaces(db: Db, faces: StoredFace[], force = false, views: Record<string, number> = {}): boolean {
  let version = versions.get(faces);
  if (!version) {
    version = String(hash(SYNC_RULES + JSON.stringify(faces) + JSON.stringify(NICKNAMES)));
    versions.set(faces, version);
  }
  version += `:${viewsVersion(views)}`;
  if (!force && getMeta(db, "people:source") === version) return false;
  const pool = nameCounts(faces.filter((f) => f.status !== "rejected"));
  const pct = famePercentilesByCategory(faces);
  db.exec("BEGIN");
  try {
    faces.forEach((f, i) => {
      upsertAnswer(db, {
        id: f.id,
        section: SECTION,
        name: f.name,
        aliases: answersOf(f, pool),
        fame: f.fame,
        facets: facetsOf(f),
      });
      upsertClue(db, {
        id: clueIdFor(f.image),
        answerId: f.id,
        media: f.image,
        credit: f.credit,
        ...faceTags(f, continentOf, views[f.qid]),
        prior: priorRating(pct[i]),
        // A person's decision overrides the automatic photo checks (src/lib/guess/quality.ts);
        // without one, the checks decide what plays.
        reviewed: f.status === "allowed" ? "approved" : f.status === "rejected" ? "rejected" : null,
      });
    });
    retireMissing(db, SECTION, faces.map((f) => f.id));
    setMeta(db, "people:source", version);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return true;
}

export type PlayFace = Face & { rating: number; answerId: string };

/** A database row as a face. Its id is the clue (photo) id, which is what the browser sees. */
export function toFace(r: ClueRow): PlayFace {
  const one = (k: string) => r.facets[k]?.[0];
  const born = Number(one("born"));
  return {
    id: r.clueId,
    answerId: r.answerId,
    name: r.name,
    aliases: r.aliases,
    category: one("category") as Category,
    korean: one("korean") === "yes",
    image: r.media,
    credit: r.credit as Face["credit"],
    region: (one("region") ?? "other") as Region,
    country: one("country"),
    born: Number.isFinite(born) && born > 0 ? born : null,
    sport: one("sport") ?? null,
    fame: r.fame,
    rating: r.rating,
  };
}
