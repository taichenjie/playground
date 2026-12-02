import "server-only";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { puzzleNumberFor } from "@/lib/daily";
import { getClue, namesIn, nicheRatings, openDb, queryClues, recordPlay, reportClue, type ClueRow, type Db } from "@/lib/guess/db";
import { initials, judge, type Named } from "@/lib/guess/judge";
import { contextualRating } from "@/lib/guess/rating";
import { SECONDS } from "@/lib/guess/scoring";
import allFaces from "@/features/whos-that/faces.json";
import { clueIdFor, facetsOf, syncFaces, type StoredFace } from "@/features/whos-that/library";
import { dailyRound, menuCounts, nicheKey, parseChoice, pickRound, poolFor, type Challenge, type Choice, type Hidden, type Item, type Revealed } from "./logic";
import { ROOM, type RoomClue } from "./room/logic";
import type { GuessSetup } from "./setups";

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

/** The Guess database, synced with faces.json. Also used by the dev-only review endpoint. */
export function libraryDb(): Db {
  g.__guessDb ??= openDb(DB_PATH);
  // Picks up new faces and review decisions whenever faces.json changes.
  syncFaces(g.__guessDb, storedFaces());
  return g.__guessDb;
}
const db = () => libraryDb();

type PlayItem = Item & { image: string };

/**
 * Clues that can be played in a section, with their difficulty for this
 * niche. While developing, before any photos are checked, unchecked faces
 * fill in so the game can be tried (rated by fame alone).
 */
function playable(setup: GuessSetup, niche: string): PlayItem[] {
  const rows = queryClues(db(), setup.library, setup.base);
  if (rows.length >= 40 || !dev) {
    const local = nicheRatings(db(), niche);
    return rows.map((r) => ({ id: r.clueId, answerId: r.answerId, facets: r.facets, image: r.media, rating: contextualRating(r.rating, local.get(r.clueId)) }));
  }
  return storedFaces()
    .filter((f) => f.status !== "rejected")
    .map((f) => ({ id: clueIdFor(f.image), answerId: f.id, facets: facetsOf(f), image: f.image, rating: -f.fame }))
    .filter((x) => Object.entries(setup.base).every(([k, v]) => v.some((value) => x.facets[k]?.includes(value))));
}

const hide = (x: PlayItem): Hidden => ({ id: x.id, image: x.image });

/** The server's own puzzle number; clients may be a day either side because of time zones. */
export const serverPuzzle = () => puzzleNumberFor(new Date());

export const dailyClues = (setup: GuessSetup, day: number) => dailyRound(playable(setup, setup.slug), setup, day).map(hide);

/** A fresh free-play round, avoiding clues the player has seen recently where possible. */
export function freeRound(setup: GuessSetup, choice: Choice, seen: string[]) {
  const pool = poolFor(playable(setup, nicheKey(setup, choice)), setup, choice);
  return { clues: pickRound(pool, setup, choice, Math.random, new Set(seen)).map(hide), pool: pool.length };
}

/** The exact clues of a challenge link, in order, leaving out any no longer in play. */
export function challengeRound(setup: GuessSetup, challenge: Challenge) {
  const byId = new Map(playable(setup, setup.slug).map((x) => [x.id, x]));
  return { clues: challenge.ids.flatMap((id) => (byId.has(id) ? [hide(byId.get(id)!)] : [])) };
}

export const options = (setup: GuessSetup, q: URLSearchParams) => {
  const choice = parseChoice(setup, q);
  return menuCounts(playable(setup, nicheKey(setup, choice)), setup, choice);
};

/* ---------- One clue ---------- */

/** A clue of this section, or null (unknown, or from another section). */
function clue(setup: GuessSetup, clueId: string): ClueRow | null {
  const row = getClue(db(), clueId);
  if (row) return Object.entries(setup.base).every(([k, v]) => v.some((value) => row.facets[k]?.includes(value))) ? row : null;
  // Developing without checked photos: unchecked faces stand in (see playable).
  if (!dev) return null;
  const f = storedFaces().find((x) => clueIdFor(x.image) === clueId);
  return f ? { clueId, answerId: f.id, name: f.name, aliases: f.aliases, fame: f.fame, rating: 1500, plays: 0, media: f.image, credit: f.credit, facets: facetsOf(f) } : null;
}

const revealed = (setup: GuessSetup, r: ClueRow): Revealed => ({
  id: r.clueId,
  image: r.media,
  name: r.name,
  tag: setup.tag(r.facets),
  credit: r.credit as Revealed["credit"],
});

type PlayInfo = { seconds: number; hint: boolean; niche: string };

/** Checks a typed answer; a correct one counts as a play for the clue's ratings (overall and in its niche). */
export function guess(setup: GuessSetup, clueId: string, typed: string, play: PlayInfo) {
  const r = clue(setup, clueId);
  if (!r) return null;
  const verdict = judge(typed.slice(0, 80), { id: r.answerId, name: r.name, aliases: r.aliases }, namesIn(db(), setup.library));
  if (!verdict.correct) return verdict;
  recordPlay(db(), clueId, { correct: true, seconds: play.seconds, hint: play.hint }, SECONDS, play.niche);
  return { ...verdict, clue: revealed(setup, r) };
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
  if (missed) recordPlay(db(), clueId, { correct: false, seconds: play.seconds, hint: play.hint }, SECONDS, play.niche);
  return { clue: revealed(setup, r) };
}

/** A player flagged the photo as wrong or unusable; enough reports take it out of play. */
export function report(setup: GuessSetup, clueId: string) {
  if (!clue(setup, clueId)) return null;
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
  const pool = poolFor(playable(setup, nicheKey(setup, choice)), setup, choice);
  const count = Math.max(...ROOM.photoChoices) + ROOM.spares;
  const clues = pickRound(pool, setup, choice, Math.random, new Set(), count).flatMap((x) => {
    const r = clue(setup, x.id);
    return r ? [{ ...revealed(setup, r), answerId: r.answerId, aliases: r.aliases }] : [];
  });
  return { clues, names: namesIn(db(), setup.library) };
}
