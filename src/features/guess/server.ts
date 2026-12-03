import "server-only";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { puzzleNumberFor } from "@/lib/daily";
import { mulberry32 } from "@/lib/daily";
import { getClue, namesIn, nicheRatings, openDb, queryClues, recordPlay, reportClue, type ClueRow, type Db } from "@/lib/guess/db";
import { initials, judge, type Named } from "@/lib/guess/judge";
import { contextualRating } from "@/lib/guess/rating";
import { SECONDS } from "@/lib/guess/scoring";
import allCountryPhotos from "@/features/country/photos.json";
import { syncCountries, type CountryPhoto } from "@/features/country/library";
import foodImport from "@/features/food/foods.json";
import allFoodPhotos from "@/features/food/photos.json";
import { syncFoods, type FoodPhoto, type ImportedFood } from "@/features/food/library";
import allAnimals from "@/features/animal/animals.json";
import allAnimalPhotos from "@/features/animal/photos.json";
import { syncAnimals } from "@/features/animal/library";
import type { Animal, AnimalPhoto } from "@/features/animal/logic";
import brandImport from "@/features/brand/brands.json";
import allBrandPhotos from "@/features/brand/photos.json";
import { syncBrands, type BrandPhoto, type ImportedBrand } from "@/features/brand/library";
import allObjectPhotos from "@/features/object/photos.json";
import { syncObjects, type ObjectPhoto } from "@/features/object/library";
import allFaces from "@/features/whos-that/faces.json";
import { clueIdFor, facetsOf, syncFaces, type StoredFace } from "@/features/whos-that/library";
import allOverrides from "@/features/guess/levels.json";
import allViews from "@/features/guess/views.json";
import allGenders from "@/features/guess/genders.json";
import { faceTags, tagsFor, type LevelOverrides } from "@/features/guess/levels";
import { countryById } from "@/features/country/countries";
import { PICTURE_LEVELS, type PictureLevel, type Reach } from "@/lib/guess/levels";
import {
  buildLadder,
  clockFor,
  EVERYONE,
  dailyRound,
  hash,
  ladderId,
  ladderPhotoIds,
  matching,
  menuCounts,
  nicheKey,
  parseChoice,
  pickOptions,
  pickRound,
  poolFor,
  type AnswerMode,
  type Challenge,
  type PickCandidate,
  type Choice,
  type Focus,
  type Hidden,
  type Item,
  type LadderSetup,
  type Revealed,
} from "./logic";
import { ROOM, type RoomClue } from "./room/logic";
import { SETUPS, type GuessSetup, type GuessSlug } from "./setups";

/*
 * Every Guess section on the shared engine. The browser only ever gets photo
 * keys for clues still in play; names, credits, answer checking and the
 * difficulty ratings stay here, in the Guess database (data/guess.db).
 */

const dev = process.env.NODE_ENV === "development";
const DB_PATH = process.env.GUESS_DB_PATH ?? join(process.cwd(), "data", "guess.db");

// One connection per server process (kept across hot reloads while developing).
const g = globalThis as { __guessDb?: Db };

const FACES_FILE = join(process.cwd(), "src", "features", "whos-that", "faces.json");
let cache: { mtime: number; faces: StoredFace[] } | null = null;

/**
 * The people library's face list. In production it's bundled with the
 * build; while developing it's read from disk, so review decisions apply at once.
 */
export function storedFaces(): StoredFace[] {
  if (!dev) return allFaces as unknown as StoredFace[];
  const mtime = statSync(FACES_FILE).mtimeMs;
  if (cache?.mtime !== mtime) cache = { mtime, faces: JSON.parse(readFileSync(FACES_FILE, "utf8")) };
  return cache.faces;
}

const COUNTRY_FILE = join(process.cwd(), "src", "features", "country", "photos.json");
let countryCache: { mtime: number; photos: CountryPhoto[] } | null = null;

/** Guess the Country's photo list: bundled in production, read from disk while developing. */
export function countryPhotos(): CountryPhoto[] {
  if (!dev) return allCountryPhotos as unknown as CountryPhoto[];
  const mtime = statSync(COUNTRY_FILE).mtimeMs;
  if (countryCache?.mtime !== mtime) countryCache = { mtime, photos: JSON.parse(readFileSync(COUNTRY_FILE, "utf8")) };
  return countryCache.photos;
}

const FOOD_FILE = join(process.cwd(), "src", "features", "food", "photos.json");
let foodCache: { mtime: number; photos: FoodPhoto[] } | null = null;

/** Guess the Food's photo list: bundled in production, read from disk while developing. */
export function foodPhotos(): FoodPhoto[] {
  if (!dev) return allFoodPhotos as unknown as FoodPhoto[];
  const mtime = statSync(FOOD_FILE).mtimeMs;
  if (foodCache?.mtime !== mtime) foodCache = { mtime, photos: JSON.parse(readFileSync(FOOD_FILE, "utf8")) };
  return foodCache.photos;
}

const OBJECT_FILE = join(process.cwd(), "src", "features", "object", "photos.json");
let objectCache: { mtime: number; photos: ObjectPhoto[] } | null = null;

/** Guess the Object's photo list: bundled in production, read from disk while developing. */
export function objectPhotos(): ObjectPhoto[] {
  if (!dev) return allObjectPhotos as unknown as ObjectPhoto[];
  const mtime = statSync(OBJECT_FILE).mtimeMs;
  if (objectCache?.mtime !== mtime) objectCache = { mtime, photos: JSON.parse(readFileSync(OBJECT_FILE, "utf8")) };
  return objectCache.photos;
}

const BRAND_FILE = join(process.cwd(), "src", "features", "brand", "photos.json");
let brandCache: { mtime: number; photos: BrandPhoto[] } | null = null;

/** Guess the Brand's product photos and logos: bundled in production, read from disk while developing. */
export function brandPhotos(): BrandPhoto[] {
  if (!dev) return allBrandPhotos as unknown as BrandPhoto[];
  const mtime = statSync(BRAND_FILE).mtimeMs;
  if (brandCache?.mtime !== mtime) brandCache = { mtime, photos: JSON.parse(readFileSync(BRAND_FILE, "utf8")) };
  return brandCache.photos;
}

const ANIMAL_FILE = join(process.cwd(), "src", "features", "animal", "photos.json");
let animalCache: { mtime: number; photos: AnimalPhoto[] } | null = null;

/** Guess the Animal's photo list: bundled in production, read from disk while developing. */
export function animalPhotos(): AnimalPhoto[] {
  if (!dev) return allAnimalPhotos as unknown as AnimalPhoto[];
  const mtime = statSync(ANIMAL_FILE).mtimeMs;
  if (animalCache?.mtime !== mtime) animalCache = { mtime, photos: JSON.parse(readFileSync(ANIMAL_FILE, "utf8")) };
  return animalCache.photos;
}

const LEVELS_FILE = join(process.cwd(), "src", "features", "guess", "levels.json");
let levelsCache: { mtime: number; overrides: LevelOverrides } | null = null;

/** Hand-checked levels and region tags by answer id: bundled in production, read from disk while developing (the levels check page writes it). */
export function levelOverrides(): LevelOverrides {
  if (!dev) return allOverrides as LevelOverrides;
  const mtime = statSync(LEVELS_FILE).mtimeMs;
  if (levelsCache?.mtime !== mtime) levelsCache = { mtime, overrides: JSON.parse(readFileSync(LEVELS_FILE, "utf8")) };
  return levelsCache.overrides;
}

const VIEWS_FILE = join(process.cwd(), "src", "features", "guess", "views.json");
let viewsCache: { mtime: number; views: Record<string, number> } | null = null;

/** Daily English Wikipedia views by Wikidata id (`npm run views`), which set people's levels: bundled in production, read from disk while developing. */
export function pageViews(): Record<string, number> {
  if (!dev) return allViews as Record<string, number>;
  const mtime = statSync(VIEWS_FILE).mtimeMs;
  if (viewsCache?.mtime !== mtime) viewsCache = { mtime, views: JSON.parse(readFileSync(VIEWS_FILE, "utf8")) };
  return viewsCache.views;
}

/** A row's facets plus its picture's level and region tag (after any hand check), so filters and pools can use them. */
function withTags(row: Pick<ClueRow, "answerId" | "level" | "reach">, facets: ClueRow["facets"], overrides: LevelOverrides): ClueRow["facets"] {
  const t = tagsFor(row, overrides);
  return { ...facets, level: [t.level], reach: [t.reach] };
}

/** The Guess database, synced with faces.json and the country, object and animal photos and the foods. Also used by the dev-only review endpoint. */
export function libraryDb(): Db {
  g.__guessDb ??= openDb(DB_PATH);
  // Picks up new photos and review decisions whenever the lists change.
  syncFaces(g.__guessDb, storedFaces(), false, pageViews());
  syncCountries(g.__guessDb, countryPhotos());
  syncObjects(g.__guessDb, objectPhotos());
  syncAnimals(g.__guessDb, allAnimals as Animal[], animalPhotos());
  syncFoods(g.__guessDb, foodImport as unknown as ImportedFood[], foodPhotos());
  syncBrands(g.__guessDb, brandImport as unknown as ImportedBrand[], brandPhotos());
  return g.__guessDb;
}
const db = () => libraryDb();

type PlayItem = Item & { image: string; focus?: Focus; tiles?: true };
/** A ladder section's answer: its playable photos, to build ladders from. */
type LadderItem = Item & { photos: { id: string; answerId: string; kind: string; image: string; rating: number }[] };

/**
 * Clues that can be played in a section, with their difficulty for this
 * niche. While developing, before any photos are checked, unchecked faces
 * fill in so the game can be tried (rated by fame alone).
 */
function playable(setup: GuessSetup, niche: string): PlayItem[] {
  const rows = queryClues(db(), setup.library, setup.base);
  // Unchecked faces only stand in for the people library.
  if (rows.length >= 40 || !dev || setup.library !== "people") {
    const local = nicheRatings(db(), niche);
    const kindFacet = setup.clue.kindFacet;
    const overrides = levelOverrides();
    return rows.map((r) => ({
      id: r.clueId,
      answerId: r.answerId,
      // A facet read from the photo itself (Guess the Animal's adult or baby photos).
      facets: withTags(r, kindFacet ? { ...r.facets, [kindFacet]: [r.kind] } : r.facets, overrides),
      image: r.media,
      rating: contextualRating(r.rating, local.get(r.clueId)),
      ...(r.focus ? { focus: r.focus } : {}),
      ...(r.kind === "logo" ? { tiles: true as const } : {}),
    }));
  }
  const overrides = levelOverrides();
  const continentOf = (iso: string) => countryById(iso)?.continent;
  return storedFaces()
    .filter((f) => f.status !== "rejected")
    .map((f) => ({ id: clueIdFor(f.image), answerId: f.id, facets: withTags({ answerId: f.id, ...faceTags(f, continentOf, pageViews()[f.qid]) }, facetsOf(f), overrides), image: f.image, rating: -f.fame }))
    .filter((x) => Object.entries(setup.base).every(([k, v]) => v.some((value) => x.facets[k]?.includes(value))));
}

const hide = (x: PlayItem): Hidden => ({ id: x.id, image: x.image, ...(x.focus ? { focus: x.focus } : {}), ...(x.tiles ? { tiles: true } : {}) });

/**
 * A ladder section's answers, one item each, with their playable photos. An
 * answer plays once it can fill a ladder of at least three photos ending in
 * a step-4 kind (flag, map or banknote). Its difficulty is the average of
 * its photos' ratings for this niche; its level and region tag are those of
 * its plainest photo (the flag or map), which is the country's own level.
 */
function ladderPlayable(setup: GuessSetup, ladder: LadderSetup, niche: string): LadderItem[] {
  const rows = queryClues(db(), setup.library, setup.base);
  const local = nicheRatings(db(), niche);
  const overrides = levelOverrides();
  const byAnswer = new Map<string, LadderItem>();
  const rank = (l: string | undefined) => PICTURE_LEVELS.indexOf(l as PictureLevel);
  for (const r of rows) {
    const item: LadderItem = byAnswer.get(r.answerId) ?? { id: r.answerId, answerId: r.answerId, facets: withTags(r, r.facets, overrides), rating: 0, photos: [] };
    // The easiest photo sets the level.
    const tags = withTags(r, {}, overrides);
    if (rank(tags.level?.[0]) < rank(item.facets.level?.[0])) item.facets = { ...item.facets, ...tags };
    item.photos.push({ id: r.clueId, answerId: r.answerId, kind: r.kind, image: r.media, rating: contextualRating(r.rating, local.get(r.clueId)) });
    byAnswer.set(r.answerId, item);
  }
  const finishers = ladder.steps[ladder.steps.length - 1];
  return [...byAnswer.values()]
    .filter((x) => x.photos.length >= 3 && x.photos.some((p) => finishers.includes(p.kind)))
    .map((x) => ({ ...x, rating: x.photos.reduce((s, p) => s + p.rating, 0) / x.photos.length }));
}

/** A ladder as the browser gets it while playing: photo keys in order, no names. */
function hideLadder(item: LadderItem, ladder: LadderSetup, rand: () => number, seen: ReadonlySet<string> = new Set()): Hidden | null {
  const photos = buildLadder(item.photos, ladder, rand, seen);
  if (photos.length < 3) return null;
  return { id: ladderId(photos), image: photos[0].image, steps: photos.map((p) => p.image) };
}

/** The server's own puzzle number; clients may be a day either side because of time zones. */
export const serverPuzzle = () => puzzleNumberFor(new Date());

export function dailyClues(setup: GuessSetup, day: number): Hidden[] {
  const ladder = setup.clue.ladder;
  if (!ladder) return dailyRound(playable(setup, setup.slug), setup, day).map(hide);
  // The same ten countries, and the same photos of each, for everyone today.
  const rand = mulberry32(hash(`guess:${setup.slug}:daily-photos:${day}`));
  return dailyRound(ladderPlayable(setup, ladder, setup.slug), setup, day).flatMap((x) => hideLadder(x, ladder, rand) ?? []);
}

/** Recent ladders whose countries a new round avoids where it can: the last three rounds'. */
const RECENT_LADDERS = 30;

/** A fresh free-play round, avoiding clues (or, for a ladder, photos and recent answers) the player has seen where possible. */
export function freeRound(setup: GuessSetup, choice: Choice, seen: string[], answer: AnswerMode = "typed") {
  const ladder = setup.clue.ladder;
  if (!ladder) {
    const items = playable(setup, nicheKey(setup, choice));
    const pool = poolFor(items, setup, choice);
    const clues = pickRound(pool, setup, choice, Math.random, new Set(seen), choice.count).map(hide);
    return { clues: answer === "pick" ? withOptions(setup, clues, items, choice) : clues, pool: pool.length };
  }
  const items = ladderPlayable(setup, ladder, nicheKey(setup, choice));
  const pool = poolFor(items, setup, choice);
  const answerOf = new Map(items.flatMap((x) => x.photos.map((p) => [p.id, x.answerId] as const)));
  const recent = new Set(seen.slice(-RECENT_LADDERS).flatMap((id) => ladderPhotoIds(id).flatMap((p) => answerOf.get(p) ?? [])));
  const seenPhotos = new Set(seen.flatMap(ladderPhotoIds));
  const clues = pickRound(pool, setup, choice, Math.random, recent, choice.count).flatMap((x) => hideLadder(x, ladder, Math.random, seenPhotos) ?? []);
  return { clues: answer === "pick" ? withOptions(setup, clues, items, choice) : clues, pool: pool.length };
}

/** The exact clues of a challenge link, in order, leaving out any no longer in play. A pick challenge brings each clue's four names. */
export function challengeRound(setup: GuessSetup, challenge: Challenge, choice: Choice = EVERYONE) {
  const ladder = setup.clue.ladder;
  if (ladder) {
    const clues = challenge.ids.flatMap((id) => ladderOf(setup, id)?.hidden ?? []);
    return { clues: challenge.answer === "pick" ? withOptions(setup, clues, ladderPlayable(setup, ladder, setup.slug), choice) : clues };
  }
  const items = playable(setup, setup.slug);
  const byId = new Map(items.map((x) => [x.id, x]));
  const clues = challenge.ids.flatMap((id) => (byId.has(id) ? [hide(byId.get(id)!)] : []));
  return { clues: challenge.answer === "pick" ? withOptions(setup, clues, items, choice) : clues };
}

/**
 * Adds the four names of a pick round to each clue: its answer and three
 * lookalikes from the same filters (the whole section when the filters
 * leave too few). Only the filters' facets count, never the player's region,
 * and ratings only to the nearest hundred, so a challenge's friend gets the
 * same four names as the sender.
 */
function withOptions(setup: GuessSetup, clues: Hidden[], items: Item[], choice: Choice): Hidden[] {
  const names = new Map(namesIn(db(), setup.library).map((n) => [n.id, n.name]));
  // People: gender from their tags, else from the committed Wikidata list (`npm run genders`), so decoys always match it.
  const genders = allGenders as Record<string, string>;
  const genderOf = new Map<string, string>();
  if (setup.library === "people") {
    for (const f of storedFaces()) {
      const g = f.tags?.gender?.[0] ?? genders[f.qid];
      if (g) genderOf.set(f.id, g);
      // Developing with unchecked faces: their names come from the face list.
      if (dev && !names.has(f.id)) names.set(f.id, f.name);
    }
  }
  const candidate = (x: Pick<Item, "answerId" | "facets" | "rating">): PickCandidate | null => {
    const name = names.get(x.answerId);
    if (!name) return null;
    const gender = x.facets.gender?.[0] ?? genderOf.get(x.answerId);
    return { answerId: x.answerId, name, tag: setup.tag(x.facets), gender, level: x.facets.level?.[0], rating: Math.round(x.rating / 100) * 100 };
  };
  const byAnswer = (xs: Item[]) => {
    const out = new Map<string, PickCandidate>();
    for (const x of xs) {
      const c = out.has(x.answerId) ? null : candidate(x);
      if (c) out.set(x.answerId, c);
    }
    return out;
  };
  const all = byAnswer(items);
  const filtered = byAnswer(matching(items, setup, choice));
  const pool = [...(filtered.size >= 12 ? filtered : all).values()];
  return clues.map((h) => {
    const r = clue(setup, h.id);
    const answer = r && (all.get(r.answerId) ?? candidate({ answerId: r.answerId, facets: r.facets, rating: r.rating }));
    return answer ? { ...h, options: pickOptions(answer, pool, h.id) } : h;
  });
}

export const options = (setup: GuessSetup, q: URLSearchParams) => {
  const choice = parseChoice(setup, q);
  const niche = nicheKey(setup, choice);
  return setup.clue.ladder ? menuCounts(ladderPlayable(setup, setup.clue.ladder, niche), setup, choice) : menuCounts(playable(setup, niche), setup, choice);
};

/* ---------- One clue ---------- */

/**
 * A ladder of this section from its id (its photo ids in order): every photo
 * must exist, show the same answer and still be in play. A single photo id
 * is a ladder of one, which is how a reported photo is looked up.
 */
function ladderOf(setup: GuessSetup, id: string): { rows: ClueRow[]; hidden: Hidden } | null {
  const ids = ladderPhotoIds(id);
  if (!ids.length || ids.length > 6) return null;
  const rows = ids.map((x) => getClue(db(), x));
  if (rows.some((r) => !r || r.answerId !== rows[0]!.answerId)) return null;
  const ok = rows as ClueRow[];
  const playableIds = new Set(queryClues(db(), setup.library, setup.base).map((r) => r.clueId));
  if (!ok.every((r) => playableIds.has(r.clueId))) return null;
  return { rows: ok, hidden: { id: ladderId(ok.map((r) => ({ id: r.clueId }))), image: ok[0].media, steps: ok.map((r) => r.media) } };
}

/** A clue of this section, or null (unknown, or from another section). For a ladder, its first photo's row. */
function clue(setup: GuessSetup, clueId: string): ClueRow | null {
  if (setup.clue.ladder) {
    const rows = ladderPhotoIds(clueId).map((x) => getClue(db(), x));
    const first = rows[0];
    return first && rows.every((r) => r && r.answerId === first.answerId) && db().prepare("SELECT 1 FROM answers WHERE id = ? AND section = ?").get(first.answerId, setup.library) ? first : null;
  }
  const row = getClue(db(), clueId);
  if (row) return Object.entries(setup.base).every(([k, v]) => v.some((value) => row.facets[k]?.includes(value))) ? row : null;
  // Developing without checked photos: unchecked faces stand in (see playable).
  if (!dev || setup.library !== "people") return null;
  const f = storedFaces().find((x) => clueIdFor(x.image) === clueId);
  return f ? { clueId, answerId: f.id, name: f.name, aliases: f.aliases, fame: f.fame, rating: 1500, plays: 0, kind: "photo", ...faceTags(f, (iso) => countryById(iso)?.continent, pageViews()[f.qid]), media: f.image, credit: f.credit, facets: facetsOf(f) } : null;
}

/** A clue's answer and credits. A ladder's id brings all its photos, each with its own credit. */
function revealed(setup: GuessSetup, r: ClueRow, id = r.clueId): Revealed {
  const out: Revealed = { id, image: r.media, name: r.name, tag: setup.tag(r.facets), credit: r.credit as Revealed["credit"], ...(r.focus ? { focus: r.focus } : {}), ...(r.kind === "logo" ? { tiles: true as const } : {}) };
  if (!setup.clue.ladder) return out;
  const steps = ladderPhotoIds(id).flatMap((x) => {
    const p = getClue(db(), x);
    return p ? [{ id: p.clueId, image: p.media, kind: p.kind, credit: p.credit as Revealed["credit"] }] : [];
  });
  return { ...out, steps };
}

/** `step`: for a ladder, the photo on screen when the clue ended (1 = the first). */
type PlayInfo = { seconds: number; hint: boolean; niche: string; step?: number; pick?: boolean };

/**
 * Records how a clue went. For a ladder, every photo shown counts: the
 * photos before the one that cracked it count as misses, that one as a
 * correct answer (timed from when it appeared), so each photo learns how
 * revealing it is. On a miss every photo shown counts as missed.
 */
function record(setup: GuessSetup, clueId: string, correct: boolean, play: PlayInfo) {
  // Picking from four is much easier than naming, so it would skew how hard a photo looks.
  if (play.pick) return;
  const ladder = setup.clue.ladder;
  // A zoom reveal's clock can differ from the usual 15s (a stepped zoom runs its steps' length).
  if (!ladder) return recordPlay(db(), clueId, { correct, seconds: play.seconds, hint: play.hint }, setup.clue.reveal === "zoom" ? clockFor(setup) : SECONDS, play.niche);
  const ids = ladderPhotoIds(clueId);
  const step = Math.min(ids.length, Math.max(1, Math.round(Number(play.step) || 1)));
  ids.slice(0, step).forEach((id, i) => {
    const last = i === step - 1;
    const seconds = last ? Math.max(0, play.seconds - i * ladder.stepSeconds) : ladder.stepSeconds;
    recordPlay(db(), id, { correct: correct && last, seconds, hint: play.hint }, ladder.stepSeconds, play.niche);
  });
}

/** Checks a typed answer; a correct one counts as a play for the clue's ratings (overall and in its niche). */
export function guess(setup: GuessSetup, clueId: string, typed: string, play: PlayInfo) {
  const r = clue(setup, clueId);
  if (!r) return null;
  const verdict = judge(typed.slice(0, 80), { id: r.answerId, name: r.name, aliases: r.aliases }, namesIn(db(), setup.library));
  if (!verdict.correct) return verdict;
  record(setup, clueId, true, play);
  return { ...verdict, clue: revealed(setup, r, clueId) };
}

/** The hint: the answer's tag (sport, role…) and initials. */
export function hint(setup: GuessSetup, clueId: string) {
  const r = clue(setup, clueId);
  return r ? { label: setup.tag(r.facets), initials: initials(r.name) } : null;
}

/** Shows the answer. `missed` records the clue as a miss for its ratings. */
export function reveal(setup: GuessSetup, clueId: string, missed: boolean, play: PlayInfo) {
  const r = clue(setup, clueId);
  if (!r) return null;
  if (missed) record(setup, clueId, false, play);
  return { clue: revealed(setup, r, clueId) };
}

/** A player flagged the photo as wrong or unusable; enough reports take it out of play. For a ladder, report one photo by its own id. */
export function report(setup: GuessSetup, clueId: string) {
  if (!clue(setup, clueId) || ladderPhotoIds(clueId).length !== 1) return null;
  reportClue(db(), clueId);
  return { ok: true };
}

/** The niche a play counts towards: the section's own key for a link's filters, so a client can't invent one. */
export const nicheFor = (setup: GuessSetup, query: unknown) => nicheKey(setup, parseChoice(setup, new URLSearchParams(typeof query === "string" ? query : "")));

/* ---------- Live rooms ---------- */

/**
 * A live room's photos, picked once for everyone: the most a room can play
 * plus spares for sudden death, with their answers (the room server judges
 * them; they never reach a phone before a photo ends), and the section's
 * names so a typo isn't forgiven when it's as close to someone else.
 */
export function roomRound(setup: GuessSetup, choice: Choice): { clues: RoomClue[]; names: Named[] } {
  const count = Math.max(...ROOM.photoChoices) + ROOM.spares;
  const ladder = setup.clue.ladder;
  const picked = ladder
    ? pickRound(poolFor(ladderPlayable(setup, ladder, nicheKey(setup, choice)), setup, choice), setup, choice, Math.random, new Set(), count).flatMap(
        (x) => hideLadder(x, ladder, Math.random)?.id ?? [],
      )
    : pickRound(poolFor(playable(setup, nicheKey(setup, choice)), setup, choice), setup, choice, Math.random, new Set(), count).map((x) => x.id);
  const clues = picked.flatMap((id) => {
    const r = clue(setup, id);
    return r ? [{ ...revealed(setup, r, id), answerId: r.answerId, aliases: r.aliases }] : [];
  });
  return { clues, names: namesIn(db(), setup.library) };
}

/* ---------- The Pixiq Daily ---------- */

/** A picture the Daily of 6 can use, from one section: shown whole and sharp (no zoom, no tiles). */
export type DailyCandidate = { id: string; answerId: string; image: string; kind: string; level: PictureLevel; reach: Reach; rating: number; logo?: true; section: GuessSlug };

/**
 * A section's pictures for the Daily: what its unfiltered play allows (grown
 * animals, no dog breeds…), every level, with each picture's level and
 * region tag. Guess the Country gives only its photos that stand alone
 * (`kinds`: a landmark, the flag or the map), one per photo.
 */
export function dailyCandidates(slug: GuessSlug, kinds?: string[]): DailyCandidate[] {
  const setup = SETUPS[slug];
  const tagged = (x: Pick<Item, "facets">) => ({ level: (x.facets.level?.[0] ?? "medium") as PictureLevel, reach: (x.facets.reach?.[0] ?? "global") as Reach });
  if (setup.clue.ladder) {
    const overrides = levelOverrides();
    const rows = queryClues(db(), setup.library, setup.base).filter((r) => !kinds || kinds.includes(r.kind));
    return rows.map((r) => ({ id: r.clueId, answerId: r.answerId, image: r.media, kind: r.kind, rating: r.rating, section: slug, ...tagged({ facets: withTags(r, r.facets, overrides) }) }));
  }
  return matching(playable(setup, setup.slug), setup, EVERYONE).map((x) => ({
    id: x.id,
    answerId: x.answerId,
    image: x.image,
    kind: x.tiles ? "logo" : "photo",
    rating: x.rating,
    section: slug,
    ...tagged(x),
    ...(x.tiles ? { logo: true as const } : {}),
  }));
}

/** A Daily picture's answer, for judging and the results: its names, a short tag, its credit, and the names of everyone else in its library. */
export function dailyAnswer(slug: GuessSlug, clueId: string) {
  const setup = SETUPS[slug];
  const r = clue(setup, clueId);
  if (!r) return null;
  return { answerId: r.answerId, name: r.name, aliases: r.aliases, tag: setup.tag(r.facets), credit: r.credit as Revealed["credit"], everyone: namesIn(db(), setup.library) };
}
