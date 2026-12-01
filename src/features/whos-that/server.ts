import "server-only";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { puzzleNumberFor } from "@/lib/daily";
import { getClue, namesIn, openDb, queryClues, recordPlay, reportClue, type Db } from "@/lib/guess/db";
import allFaces from "./faces.json";
import { SECTION, syncFaces, toFace, type PlayFace, type StoredFace } from "./library.ts";
import { CATEGORY_LABEL, SECONDS, dailyRound, initials, judge, optionCounts, pickRound, poolFor, revealed, type Filters, type Hidden } from "./logic.ts";

/*
 * Who's That? on the shared Guess engine. The browser only ever gets photo
 * keys for faces still in play; names, credits, answer checking and the
 * difficulty ratings stay here, in the Guess database.
 */

const dev = process.env.NODE_ENV === "development";
const db = () => libraryDb();
const DB_PATH = process.env.GUESS_DB_PATH ?? join(process.cwd(), "data", "guess.db");

// One connection per server process (kept across hot reloads while developing).
const g = globalThis as { __guessDb?: Db };

const FACES_FILE = join(process.cwd(), "src", "features", "whos-that", "faces.json");
let cache: { mtime: number; faces: StoredFace[] } | null = null;

/**
 * The face list. In production it's bundled with the build; while
 * developing it's read from disk, so review decisions apply at once.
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

/**
 * Faces that can be played: passed the automatic photo checks, or allowed
 * by a person. While developing, before any photos are checked, unchecked
 * faces fill in so the game can be tried.
 */
function playable(): PlayFace[] {
  const faces = queryClues(db(), SECTION).map(toFace);
  if (faces.length >= 40 || !dev) return faces;
  return storedFaces().filter((f) => f.status !== "rejected").map((f) => ({ ...f, answerId: f.id, rating: -f.fame }));
}

const hide = (f: PlayFace): Hidden => ({ id: f.id, image: f.image });

/** The server's own puzzle number; clients may be a day either side because of time zones. */
export const serverPuzzle = () => puzzleNumberFor(new Date());

export const dailyFaces = (day: number) => dailyRound(playable(), day).map(hide);

/** A fresh free-play round, avoiding faces the player has seen recently where possible. */
export function freeRound(filters: Filters, seen: string[]) {
  const pool = poolFor(playable(), filters);
  return { faces: pickRound(pool, filters, Math.random, new Set(seen)).map(hide), pool: pool.length };
}

export const options = (filters: Filters) => optionCounts(playable(), filters);

const face = (clueId: string) => {
  const row = getClue(db(), clueId);
  return row ? toFace(row) : null;
};

/** Checks a typed answer; a correct one counts as a play for the photo's difficulty rating. */
export function guess(clueId: string, typed: string, play: { seconds: number; hint: boolean }) {
  const f = face(clueId);
  if (!f) return null;
  const verdict = judge(typed.slice(0, 80), { id: f.answerId, name: f.name, aliases: f.aliases }, namesIn(db(), SECTION));
  if (!verdict.correct) return verdict;
  recordPlay(db(), clueId, { correct: true, seconds: play.seconds, hint: play.hint }, SECONDS);
  return { ...verdict, face: revealed(f) };
}

export function hint(clueId: string) {
  const f = face(clueId);
  return f ? { category: CATEGORY_LABEL[f.category], initials: initials(f.name) } : null;
}

/** Shows who it was. `missed` records the face as a miss for its difficulty rating. */
export function reveal(clueId: string, missed: boolean, play: { seconds: number; hint: boolean }) {
  const f = face(clueId);
  if (!f) return null;
  if (missed) recordPlay(db(), clueId, { correct: false, seconds: play.seconds, hint: play.hint }, SECONDS);
  return { face: revealed(f) };
}

/** A player flagged the photo as wrong or unusable; enough reports take it out of play. */
export function report(clueId: string) {
  if (!getClue(db(), clueId)) return null;
  reportClue(db(), clueId);
  return { ok: true };
}
