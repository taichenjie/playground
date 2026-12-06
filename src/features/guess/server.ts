import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { puzzleNumberFor } from "@/lib/daily";
import { mulberry32 } from "@/lib/daily";
import type { ClueRow } from "@/lib/guess/db";
import { Library, type LibrarySnapshot, type SectionIndex } from "@/lib/guess/library";
import { d1Sql, isReported, nicheRatings, recordPlays, reportClue, sectionStats, sqliteSql, type ClueStats, type D1Like, type NicheStats, type PlayEntry, type Sql } from "@/lib/guess/store";
import { initials, judge, type Named } from "@/lib/guess/judge";
import { contextualRating } from "@/lib/guess/rating";
import { SECONDS } from "@/lib/guess/scoring";
import { faceTags, tagsFor } from "@/features/guess/levels";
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
  easyFirst,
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
import { commonsFile } from "@/features/guess-daily/logic";

/*
 * Every Guess section on the shared engine. The browser only ever gets photo
 * keys for clues still in play; names, credits, answer checking and the
 * difficulty ratings stay here.
 *
 * Two parts (see src/lib/guess/library.ts and store.ts):
 *   the library  answers and playable photos, read-only, held in memory.
 *                On Cloudflare it ships inside the Worker (`npm run library`
 *                writes it; cloudflare/worker.ts loads it). On the laptop it
 *                comes from data/guess.db, synced with the JSON lists.
 *   the store    ratings, plays and reports learned from play: D1 on
 *                Cloudflare, data/guess.db on the laptop.
 */

const dev = process.env.NODE_ENV === "development";

const g = globalThis as { __pixiqLibrary?: LibrarySnapshot; __pixiqLib?: Library; __guessSql?: Sql };

/** True inside the Cloudflare Worker, which ships the library (cloudflare/worker.ts). */
const onCloudflare = () => !!g.__pixiqLibrary;

/** The laptop's library source: the JSON lists and data/guess.db. Never loaded on Cloudflare, so node:sqlite stays out. */
const source = () => import("./source");

async function library(): Promise<Library> {
  const shipped = g.__pixiqLibrary;
  if (shipped) return (g.__pixiqLib ??= new Library(shipped));
  const snapshot = (await source()).librarySnapshot();
  if (g.__pixiqLib?.snapshot !== snapshot) g.__pixiqLib = new Library(snapshot);
  return g.__pixiqLib;
}

async function store(): Promise<Sql> {
  if (onCloudflare()) return d1Sql((getCloudflareContext().env as unknown as { DB: D1Like }).DB);
  return (g.__guessSql ??= sqliteSql((await source()).libraryDb()));
}

/**
 * What players have taught the engine changes slowly, so on Cloudflare each
 * copy of the Worker reads it at most every 30 seconds (D1's free plan counts
 * rows read). While developing it's read fresh every time.
 */
const LEARNED_TTL = dev ? 0 : 30_000;
const learned = new Map<string, { at: number; value: Promise<unknown> }>();

function remember<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = learned.get(key);
  if (hit && Date.now() - hit.at < LEARNED_TTL) return hit.value as Promise<T>;
  const value = load().catch((e) => {
    learned.delete(key);
    throw e;
  });
  if (learned.size > 500) learned.clear();
  learned.set(key, { at: Date.now(), value });
  return value;
}

const statsOf = async (section: string) => remember<Map<string, ClueStats>>(`s:${section}`, async () => sectionStats(await store(), section));
const nicheOf = async (niche: string) => remember<Map<string, NicheStats>>(`n:${niche}`, async () => nicheRatings(await store(), niche));

/** A clue's facets plus its picture's level and region tag (after any hand check), so filters and pools can use them. */
const withTags = (r: Pick<ClueRow, "level" | "reach">, facets: ClueRow["facets"]): ClueRow["facets"] => ({ ...facets, level: [r.level], reach: [r.reach] });

type PlayItem = Item & { image: string; focus?: Focus; tiles?: true };
/** A ladder section's answer: its playable photos, to build ladders from. */
type LadderItem = Item & { photos: { id: string; answerId: string; kind: string; image: string; rating: number }[] };

/**
 * Clues that can be played in a section, with their difficulty for this
 * niche. `useLearned` false leaves out what players taught (ratings and
 * reports), so every copy of the server picks the same Daily. While
 * developing, before any photos are checked, unchecked faces fill in so the
 * game can be tried (rated by fame alone).
 */
async function playable(L: Library, setup: GuessSetup, niche: string, useLearned = true): Promise<PlayItem[]> {
  const rows = L.section(setup.library).query(setup.base);
  // Unchecked faces only stand in for the people library.
  if (rows.length >= 40 || !dev || setup.library !== "people") {
    const [stats, local] = useLearned ? await Promise.all([statsOf(setup.library), nicheOf(niche)]) : [new Map<string, ClueStats>(), new Map<string, NicheStats>()];
    const kindFacet = setup.clue.kindFacet;
    return rows
      .filter((r) => !isReported(stats.get(r.clueId)))
      .map((r) => ({
        id: r.clueId,
        answerId: r.answerId,
        // A facet read from the photo itself (Guess the Animal's adult or baby photos).
        facets: withTags(r, kindFacet ? { ...r.facets, [kindFacet]: [r.kind] } : r.facets),
        image: r.media,
        rating: contextualRating(stats.get(r.clueId)?.rating ?? r.rating, local.get(r.clueId)),
        ...(r.focus ? { focus: r.focus } : {}),
        ...(r.kind === "logo" ? { tiles: true as const } : {}),
      }));
  }
  const src = await source();
  const { clueIdFor, facetsOf } = src;
  const overrides = src.levelOverrides();
  const views = src.pageViews();
  const continentOf = (iso: string) => countryById(iso)?.continent;
  return src
    .storedFaces()
    .filter((f) => f.status !== "rejected")
    .map((f) => ({ id: clueIdFor(f.image), answerId: f.id, facets: withTags(tagsFor({ answerId: f.id, ...faceTags(f, continentOf, views[f.qid]) }, overrides), facetsOf(f)), image: f.image, rating: -f.fame }))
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
async function ladderPlayable(L: Library, setup: GuessSetup, ladder: LadderSetup, niche: string, useLearned = true): Promise<LadderItem[]> {
  const rows = L.section(setup.library).query(setup.base);
  const [stats, local] = useLearned ? await Promise.all([statsOf(setup.library), nicheOf(niche)]) : [new Map<string, ClueStats>(), new Map<string, NicheStats>()];
  const byAnswer = new Map<string, LadderItem>();
  const rank = (l: string | undefined) => PICTURE_LEVELS.indexOf(l as PictureLevel);
  for (const r of rows) {
    if (isReported(stats.get(r.clueId))) continue;
    const item: LadderItem = byAnswer.get(r.answerId) ?? { id: r.answerId, answerId: r.answerId, facets: withTags(r, r.facets), rating: 0, photos: [] };
    // The easiest photo sets the level.
    const tags = withTags(r, {});
    if (rank(tags.level?.[0]) < rank(item.facets.level?.[0])) item.facets = { ...item.facets, ...tags };
    item.photos.push({ id: r.clueId, answerId: r.answerId, kind: r.kind, image: r.media, rating: contextualRating(stats.get(r.clueId)?.rating ?? r.rating, local.get(r.clueId)) });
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

/** A section's Daily Ten. Ratings learned from play are left out, so every copy of the server picks the same ten. */
export async function dailyClues(setup: GuessSetup, day: number): Promise<Hidden[]> {
  const L = await library();
  const ladder = setup.clue.ladder;
  if (!ladder) return dailyRound(await playable(L, setup, setup.slug, false), setup, day).map(hide);
  // The same ten countries, and the same photos of each, for everyone today.
  const rand = mulberry32(hash(`guess:${setup.slug}:daily-photos:${day}`));
  return dailyRound(await ladderPlayable(L, setup, ladder, setup.slug, false), setup, day).flatMap((x) => hideLadder(x, ladder, rand) ?? []);
}

/** Recent ladders whose countries a new round avoids where it can: the last three rounds'. */
const RECENT_LADDERS = 30;

/** A fresh free-play round, avoiding clues (or, for a ladder, photos and recent answers) the player has seen where possible. */
export async function freeRound(setup: GuessSetup, choice: Choice, seen: string[], answer: AnswerMode = "typed") {
  const L = await library();
  const ladder = setup.clue.ladder;
  if (!ladder) {
    const items = await playable(L, setup, nicheKey(setup, choice));
    const pool = poolFor(items, setup, choice);
    const clues = easyFirst(pickRound(pool, setup, choice, Math.random, new Set(seen), choice.count)).map(hide);
    return { clues: answer === "pick" ? await withOptions(L, setup, clues, items, nicheKey(setup, choice), choice) : clues, pool: pool.length };
  }
  const items = await ladderPlayable(L, setup, ladder, nicheKey(setup, choice));
  const pool = poolFor(items, setup, choice);
  const answerOf = new Map(items.flatMap((x) => x.photos.map((p) => [p.id, x.answerId] as const)));
  const recent = new Set(seen.slice(-RECENT_LADDERS).flatMap((id) => ladderPhotoIds(id).flatMap((p) => answerOf.get(p) ?? [])));
  const seenPhotos = new Set(seen.flatMap(ladderPhotoIds));
  const clues = easyFirst(pickRound(pool, setup, choice, Math.random, recent, choice.count)).flatMap((x) => hideLadder(x, ladder, Math.random, seenPhotos) ?? []);
  return { clues: answer === "pick" ? await withOptions(L, setup, clues, items, nicheKey(setup, choice), choice) : clues, pool: pool.length };
}

/** The exact clues of a challenge link, in order, leaving out any no longer in play. A pick challenge brings each clue's four names. */
export async function challengeRound(setup: GuessSetup, challenge: Challenge, choice: Choice = EVERYONE) {
  const L = await library();
  const ladder = setup.clue.ladder;
  if (ladder) {
    const clues = challenge.ids.flatMap((id) => ladderOf(L, setup, id)?.hidden ?? []);
    return { clues: challenge.answer === "pick" ? await withOptions(L, setup, clues, await ladderPlayable(L, setup, ladder, setup.slug), setup.slug, choice) : clues };
  }
  const items = await playable(L, setup, setup.slug);
  const byId = new Map(items.map((x) => [x.id, x]));
  const clues = challenge.ids.flatMap((id) => (byId.has(id) ? [hide(byId.get(id)!)] : []));
  return { clues: challenge.answer === "pick" ? await withOptions(L, setup, clues, items, setup.slug, choice) : clues };
}

/**
 * Adds the four names of a pick round to each clue: its answer and three
 * lookalikes from the same filters (the whole section when the filters
 * leave too few). Only the filters' facets count, never the player's region,
 * and ratings only to the nearest hundred, so a challenge's friend gets the
 * same four names as the sender.
 */
type CandidatePool = { all: Map<string, PickCandidate>; pool: PickCandidate[] };

async function withOptions(L: Library, setup: GuessSetup, clues: Hidden[], items: Item[], itemsNiche: string, choice: Choice): Promise<Hidden[]> {
  const sec = L.section(setup.library);
  let names = sec.nameOf;
  // People: gender from their tags, else from the Wikidata list (`npm run genders`), so decoys always match it.
  let genderOf = sec.genders;
  // Developing with unchecked faces: their names and genders come from the face list.
  if (dev && setup.library === "people" && !onCloudflare()) {
    names = new Map(names);
    genderOf = new Map(genderOf);
    const src = await source();
    const wikidata = src.genders();
    for (const f of src.storedFaces()) {
      const g = f.tags?.gender?.[0] ?? wikidata[f.qid];
      if (g && !genderOf.has(f.id)) genderOf.set(f.id, g);
      if (!names.has(f.id)) names.set(f.id, f.name);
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
  // The same for every round of these filters until ratings are read again, so worked out once per copy of the server.
  const { all, pool } = await remember<CandidatePool>(`p:${setup.slug}:${itemsNiche}:${JSON.stringify(choice.facets)}`, async () => {
    const all = byAnswer(items);
    const filtered = byAnswer(matching(items, setup, choice));
    // In pickOptions' own order already, so its sort costs next to nothing for each clue.
    const pool = [...(filtered.size >= 12 ? filtered : all).values()].sort((a, b) => (a.answerId < b.answerId ? -1 : a.answerId > b.answerId ? 1 : 0));
    return { all, pool };
  });
  const out: Hidden[] = [];
  for (const h of clues) {
    const r = await clue(L, setup, h.id);
    const answer = r && (all.get(r.answerId) ?? candidate({ answerId: r.answerId, facets: r.facets, rating: r.rating }));
    out.push(answer ? { ...h, options: pickOptions(answer, pool, h.id) } : h);
  }
  return out;
}

/**
 * The menu's counts for a section and its filters. Counting every filter's
 * choices over a big section takes longer than the free plan allows per
 * visit, and the counts barely move, so each copy of the server keeps them
 * for five minutes.
 */
const MENU_TTL = dev ? 0 : 5 * 60_000;
const menus = new Map<string, { at: number; value: Promise<ReturnType<typeof menuCounts>> }>();

export function options(setup: GuessSetup, q: URLSearchParams) {
  const choice = parseChoice(setup, q);
  const niche = nicheKey(setup, choice);
  const key = `${setup.slug}?${q}`;
  const hit = menus.get(key);
  if (hit && Date.now() - hit.at < MENU_TTL) return hit.value;
  const value = (async () => {
    const L = await library();
    return setup.clue.ladder ? menuCounts(await ladderPlayable(L, setup, setup.clue.ladder, niche), setup, choice) : menuCounts(await playable(L, setup, niche), setup, choice);
  })();
  value.catch(() => menus.delete(key));
  if (menus.size > 500) menus.clear();
  menus.set(key, { at: Date.now(), value });
  return value;
}

/* ---------- One clue ---------- */

/**
 * A ladder of this section from its id (its photo ids in order): every photo
 * must be in play and show the same answer. A single photo id is a ladder
 * of one, which is how a reported photo is looked up.
 */
function ladderOf(L: Library, setup: GuessSetup, id: string): { rows: ClueRow[]; hidden: Hidden } | null {
  const ids = ladderPhotoIds(id);
  if (!ids.length || ids.length > 6) return null;
  const sec = L.section(setup.library);
  const rows = ids.map((x) => sec.clue(x));
  if (rows.some((r) => !r || r.answerId !== rows[0]!.answerId)) return null;
  const ok = rows as ClueRow[];
  return { rows: ok, hidden: { id: ladderId(ok.map((r) => ({ id: r.clueId }))), image: ok[0].media, steps: ok.map((r) => r.media) } };
}

/** A clue of this section, or null (unknown, or from another section). For a ladder, its first photo's row. */
async function clue(L: Library, setup: GuessSetup, clueId: string): Promise<ClueRow | null> {
  const sec = L.section(setup.library);
  if (setup.clue.ladder) {
    const rows = ladderPhotoIds(clueId).map((x) => sec.clue(x));
    const first = rows[0];
    return first && rows.every((r) => r && r.answerId === first.answerId) ? first : null;
  }
  const row = sec.clue(clueId);
  if (row) return Object.entries(setup.base).every(([k, v]) => v.some((value) => row.facets[k]?.includes(value))) ? row : null;
  // Developing without checked photos: unchecked faces stand in (see playable).
  if (!dev || setup.library !== "people" || onCloudflare()) return null;
  const src = await source();
  const { clueIdFor, facetsOf } = src;
  const f = src.storedFaces().find((x) => clueIdFor(x.image) === clueId);
  return f ? { clueId, answerId: f.id, name: f.name, aliases: f.aliases, fame: f.fame, rating: 1500, plays: 0, kind: "photo", ...faceTags(f, (iso) => countryById(iso)?.continent, src.pageViews()[f.qid]), media: f.image, credit: f.credit, facets: facetsOf(f) } : null;
}

/** A clue's answer and credits. A ladder's id brings all its photos, each with its own credit. */
function revealed(sec: SectionIndex, setup: GuessSetup, r: ClueRow, id = r.clueId): Revealed {
  const out: Revealed = { id, image: r.media, name: r.name, tag: setup.tag(r.facets), credit: r.credit as Revealed["credit"], ...(r.focus ? { focus: r.focus } : {}), ...(r.kind === "logo" ? { tiles: true as const } : {}) };
  if (!setup.clue.ladder) return out;
  const steps = ladderPhotoIds(id).flatMap((x) => {
    const p = sec.clue(x);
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
async function record(L: Library, setup: GuessSetup, clueId: string, correct: boolean, play: PlayInfo) {
  // Picking from four is much easier than naming, so it would skew how hard a photo looks.
  if (play.pick) return;
  const sec = L.section(setup.library);
  const entry = (id: string, p: PlayEntry["play"], clock: number): PlayEntry[] => {
    const row = sec.clue(id);
    return row ? [{ clueId: id, section: setup.library, prior: row.rating, play: p, clock }] : [];
  };
  const ladder = setup.clue.ladder;
  // A zoom reveal's clock can differ from the usual 15s (a stepped zoom runs its steps' length).
  if (!ladder) {
    return recordPlays(await store(), entry(clueId, { correct, seconds: play.seconds, hint: play.hint }, setup.clue.reveal === "zoom" ? clockFor(setup) : SECONDS), play.niche);
  }
  const ids = ladderPhotoIds(clueId);
  const step = Math.min(ids.length, Math.max(1, Math.round(Number(play.step) || 1)));
  const entries = ids.slice(0, step).flatMap((id, i) => {
    const last = i === step - 1;
    const seconds = last ? Math.max(0, play.seconds - i * ladder.stepSeconds) : ladder.stepSeconds;
    return entry(id, { correct: correct && last, seconds, hint: play.hint }, ladder.stepSeconds);
  });
  return recordPlays(await store(), entries, play.niche);
}

/** Checks a typed answer; a correct one counts as a play for the clue's ratings (overall and in its niche). */
export async function guess(setup: GuessSetup, clueId: string, typed: string, play: PlayInfo) {
  const L = await library();
  const r = await clue(L, setup, clueId);
  if (!r) return null;
  const sec = L.section(setup.library);
  const verdict = judge(typed.slice(0, 80), { id: r.answerId, name: r.name, aliases: r.aliases }, sec.names);
  if (!verdict.correct) return verdict;
  await record(L, setup, clueId, true, play);
  return { ...verdict, clue: revealed(sec, setup, r, clueId) };
}

/** The hint: the answer's tag (sport, role…) and initials. */
export async function hint(setup: GuessSetup, clueId: string) {
  const r = await clue(await library(), setup, clueId);
  return r ? { label: setup.tag(r.facets), initials: initials(r.name) } : null;
}

/** Shows the answer. `missed` records the clue as a miss for its ratings. */
export async function reveal(setup: GuessSetup, clueId: string, missed: boolean, play: PlayInfo) {
  const L = await library();
  const r = await clue(L, setup, clueId);
  if (!r) return null;
  if (missed) await record(L, setup, clueId, false, play);
  return { clue: revealed(L.section(setup.library), setup, r, clueId) };
}

/** A player flagged the photo as wrong or unusable; enough reports take it out of play. For a ladder, report one photo by its own id. */
export async function report(setup: GuessSetup, clueId: string) {
  const L = await library();
  if (!(await clue(L, setup, clueId)) || ladderPhotoIds(clueId).length !== 1) return null;
  const row = L.section(setup.library).clue(clueId);
  if (row) await reportClue(await store(), clueId, setup.library, row.rating);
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
export async function roomRound(setup: GuessSetup, choice: Choice): Promise<{ clues: RoomClue[]; names: Named[] }> {
  const L = await library();
  const sec = L.section(setup.library);
  const count = Math.max(...ROOM.photoChoices) + ROOM.spares;
  const ladder = setup.clue.ladder;
  const picked = ladder
    ? pickRound(poolFor(await ladderPlayable(L, setup, ladder, nicheKey(setup, choice)), setup, choice), setup, choice, Math.random, new Set(), count).flatMap(
        (x) => hideLadder(x, ladder, Math.random)?.id ?? [],
      )
    : pickRound(poolFor(await playable(L, setup, nicheKey(setup, choice)), setup, choice), setup, choice, Math.random, new Set(), count).map((x) => x.id);
  const clues: RoomClue[] = [];
  for (const id of picked) {
    const r = await clue(L, setup, id);
    if (r) clues.push({ ...revealed(sec, setup, r, id), answerId: r.answerId, aliases: r.aliases });
  }
  return { clues, names: sec.names };
}

/* ---------- The Pixiq Daily ---------- */

/** A picture the Daily of 6 can use, from one section: shown whole and sharp (no zoom, no tiles). */
/** `file`: the Commons file the photo came from; `names`: the answer's name and other names (for the Daily's picture check). */
export type DailyCandidate = { id: string; answerId: string; image: string; kind: string; level: PictureLevel; reach: Reach; rating: number; logo?: true; section: GuessSlug; file: string; names: string[] };

/**
 * A section's pictures for the Daily: what its unfiltered play allows (grown
 * animals, no dog breeds…), every level, with each picture's level and
 * region tag. Guess the Country gives only its photos that stand alone
 * (`kinds`: a landmark, the flag or the map), one per photo. Ratings are the
 * library's own, not learned ones, so every copy of the server picks the
 * same six.
 */
/** A photo's Commons file name and its answer's names. */
const origin = (r: { name: string; aliases: string[]; credit: unknown }) => ({
  file: commonsFile((r.credit as { source?: unknown } | null)?.source),
  names: [r.name, ...r.aliases],
});

export async function dailyCandidates(slug: GuessSlug, kinds?: string[]): Promise<DailyCandidate[]> {
  const L = await library();
  const setup = SETUPS[slug];
  const tagged = (x: Pick<Item, "facets">) => ({ level: (x.facets.level?.[0] ?? "medium") as PictureLevel, reach: (x.facets.reach?.[0] ?? "global") as Reach });
  if (setup.clue.ladder) {
    const rows = L.section(setup.library).query(setup.base).filter((r) => !kinds || kinds.includes(r.kind));
    return rows.map((r) => ({ id: r.clueId, answerId: r.answerId, image: r.media, kind: r.kind, rating: r.rating, section: slug, ...origin(r), ...tagged({ facets: withTags(r, r.facets) }) }));
  }
  const section = L.section(setup.library);
  return matching(await playable(L, setup, setup.slug, false), setup, EVERYONE).map((x) => {
    const r = section.clue(x.id);
    return {
      id: x.id,
      answerId: x.answerId,
      image: x.image,
      kind: r?.kind ?? (x.tiles ? "logo" : "photo"),
      rating: x.rating,
      section: slug,
      ...(r ? origin(r) : { file: "", names: [] }),
      ...tagged(x),
      ...(x.tiles ? { logo: true as const } : {}),
    };
  });
}

/** A Daily picture's answer, for judging and the results: its names, a short tag, its credit, and the names of everyone else in its library. */
export async function dailyAnswer(slug: GuessSlug, clueId: string) {
  const L = await library();
  const setup = SETUPS[slug];
  const r = await clue(L, setup, clueId);
  if (!r) return null;
  return { answerId: r.answerId, name: r.name, aliases: r.aliases, tag: setup.tag(r.facets), credit: r.credit as Revealed["credit"], everyone: L.section(setup.library).names };
}

