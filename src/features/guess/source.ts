/*
 * Where the Guess library comes from, on the laptop: the JSON lists in
 * src/features (faces.json, each section's photos.json, levels.json…) and
 * the library database they are synced into (data/guess.db, which also
 * holds the automatic photo checks).
 *
 * Used by the dev server, the review pages and `npm run library`, never on
 * Cloudflare: there the library ships with the build (see library.ts), so
 * this file and node:sqlite stay out of the Worker's path. Lists are read
 * from disk and re-read when they change, so review decisions apply at once.
 * Relative imports only, so scripts can run it with plain Node.
 */

import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { openDb, queryClues, type Db } from "../../lib/guess/db.ts";
import type { LibraryAnswer, LibrarySection, LibrarySnapshot } from "../../lib/guess/library.ts";
import { syncCountries, type CountryPhoto } from "../country/library.ts";
import { syncFoods, type FoodPhoto, type ImportedFood } from "../food/library.ts";
import { syncAnimals } from "../animal/library.ts";
import type { Animal, AnimalPhoto } from "../animal/logic.ts";
import { syncBrands, type BrandPhoto, type ImportedBrand } from "../brand/library.ts";
import { syncObjects, type ObjectPhoto } from "../object/library.ts";
import { syncFaces, type StoredFace } from "../whos-that/library.ts";

// For the dev server's stand-in faces (see playable in server.ts), which can't import the face library itself.
export { clueIdFor, facetsOf } from "../whos-that/library.ts";
import { tagsFor, type LevelOverrides } from "./levels.ts";

const ROOT = process.cwd();
const DB_PATH = process.env.GUESS_DB_PATH ?? join(ROOT, "data", "guess.db");
const file = (...parts: string[]) => join(ROOT, "src", "features", ...parts);

const cached = new Map<string, { mtime: number; value: unknown }>();

/** A JSON list, read again only when the file changes. */
function json<T>(path: string): T {
  const mtime = statSync(path).mtimeMs;
  const hit = cached.get(path);
  if (hit?.mtime === mtime) return hit.value as T;
  const value = JSON.parse(readFileSync(path, "utf8")) as T;
  cached.set(path, { mtime, value });
  return value;
}

/** The people library's face list (faces.json). */
export const storedFaces = () => json<StoredFace[]>(file("whos-that", "faces.json"));
export const countryPhotos = () => json<CountryPhoto[]>(file("country", "photos.json"));
export const foodPhotos = () => json<FoodPhoto[]>(file("food", "photos.json"));
export const objectPhotos = () => json<ObjectPhoto[]>(file("object", "photos.json"));
export const brandPhotos = () => json<BrandPhoto[]>(file("brand", "photos.json"));
export const animalPhotos = () => json<AnimalPhoto[]>(file("animal", "photos.json"));
/** Hand-checked levels and region tags by answer id (the levels check page writes it). */
export const levelOverrides = () => json<LevelOverrides>(file("guess", "levels.json"));
/** Daily English Wikipedia views by Wikidata id (`npm run views`), which set people's levels. */
export const pageViews = () => json<Record<string, number>>(file("guess", "views.json"));
/** People's gender from Wikidata (`npm run genders`), by Wikidata id. */
export const genders = () => json<Record<string, string>>(file("guess", "genders.json"));

// One connection per server process (kept across hot reloads while developing).
const g = globalThis as { __guessDb?: Db };

/** The library database, synced with every section's lists. Also used by the dev-only review endpoints. */
export function libraryDb(): Db {
  g.__guessDb ??= openDb(DB_PATH);
  // Picks up new photos and review decisions whenever the lists change.
  syncFaces(g.__guessDb, storedFaces(), false, pageViews());
  syncCountries(g.__guessDb, countryPhotos());
  syncObjects(g.__guessDb, objectPhotos());
  syncAnimals(g.__guessDb, json<Animal[]>(file("animal", "animals.json")), animalPhotos());
  syncFoods(g.__guessDb, json<ImportedFood[]>(file("food", "foods.json")), foodPhotos());
  syncBrands(g.__guessDb, json<ImportedBrand[]>(file("brand", "brands.json")), brandPhotos());
  return g.__guessDb;
}

/** What the library was synced from, so an export is redone only when something changed. */
function sourceVersion(db: Db): string {
  const meta = db.prepare("SELECT key, value FROM meta WHERE key LIKE '%:source' ORDER BY key").all() as { key: string; value: string }[];
  const checks = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(quality)), 0) AS q, GROUP_CONCAT(DISTINCT status) AS s FROM clues").get() as Record<string, unknown>;
  const levels = statSync(file("guess", "levels.json")).mtimeMs;
  return JSON.stringify([meta, checks, levels]);
}

let exported: LibrarySnapshot | null = null;

/**
 * The playable library: active answers, and photos that passed the checks
 * or a person's review, with hand-checked levels applied. This is what
 * `npm run library` writes for the Cloudflare build.
 */
export function librarySnapshot(db = libraryDb()): LibrarySnapshot {
  const version = sourceVersion(db);
  if (exported?.version === version) return exported;
  const overrides = levelOverrides();
  const people = new Map(storedFaces().map((f) => [f.id, f]));
  const wikidata = genders();
  const genderOf = (id: string) => {
    const f = people.get(id);
    return f ? (f.tags?.gender?.[0] ?? wikidata[f.qid]) : undefined;
  };
  const sections: Record<string, LibrarySection> = {};
  const names = db.prepare("SELECT DISTINCT section FROM answers WHERE status = 'active' ORDER BY section").all() as { section: string }[];
  for (const { section } of names) {
    const rows = queryClues(db, section);
    const facets = new Map(rows.map((r) => [r.answerId, r.facets]));
    const answers = (db.prepare("SELECT id, name, aliases, fame FROM answers WHERE section = ? AND status = 'active' ORDER BY id").all(section) as {
      id: string;
      name: string;
      aliases: string;
      fame: number;
    }[]).map((a): LibraryAnswer => {
      const gender = section === "people" ? genderOf(a.id) : undefined;
      return { id: a.id, name: a.name, aliases: JSON.parse(a.aliases) as string[], fame: a.fame, facets: facets.get(a.id) ?? {}, ...(gender ? { gender } : {}) };
    });
    const clues = rows.map((r) => ({
      id: r.clueId,
      answerId: r.answerId,
      kind: r.kind,
      ...tagsFor(r, overrides),
      rating: r.rating,
      media: r.media,
      credit: r.credit,
      ...(r.focus ? { focus: r.focus } : {}),
    }));
    sections[section] = { answers, clues };
  }
  exported = { version, sections };
  return exported;
}
