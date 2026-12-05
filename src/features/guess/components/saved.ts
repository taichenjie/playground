/*
 * What a Guess section keeps in the browser: preferences, each day's Daily
 * Ten result, the round in progress, the section's own streak and recently
 * seen clues. One localStorage entry per section.
 */

import type { DailyStreak } from "@/lib/daily";
import type { Answer } from "@/lib/guess/scoring";
import { readJSON, writeJSON } from "@/lib/storage";
import { parseAnswerMode, type AnswerMode, type Hidden, type Revealed } from "../logic";
import { parsePractice, type Practice } from "../practice";
import type { GuessSlug } from "../setups";

export type Mode = "daily" | "free" | "challenge";

export type Result = {
  mode: Mode;
  /** The round's filters as a link query. */
  query: string;
  answers: Answer[];
  clues: Revealed[];
  /** A challenge's score to beat, if the link carried one. */
  beat?: number | null;
  /** How it was answered; typed if missing (older results). */
  answer?: AnswerMode;
};

/** Today's Daily Ten while it's being played, so leaving and coming back resumes it. */
export type Live = { day: number; clues: Hidden[]; answers: Answer[]; revealed: (Revealed | null)[]; started: number };

export type Saved = {
  /** Free-play filters as a link query. */
  prefs: string;
  daily: Record<number, Result>;
  live: Live | null;
  streak: DailyStreak;
  /** Recently played clue ids, so free play avoids repeats. */
  seen: string[];
  free: { rounds: number; best: number };
};

export const NEW_STREAK: DailyStreak = { played: 0, currentStreak: 0, maxStreak: 0, lastCompleted: null };

const NEW_SAVED: Saved = { prefs: "", daily: {}, live: null, streak: NEW_STREAK, seen: [], free: { rounds: 0, best: 0 } };

export const storageKey = (slug: GuessSlug) => `pg:guess:${slug}:v1`;

export function load(slug: GuessSlug): Saved {
  const saved = readJSON<Partial<Saved>>(storageKey(slug));
  if (saved) return { ...NEW_SAVED, ...saved };
  // Who's That? had one mixed daily; its streak carries over to both people sections.
  const old = readJSON<{ streak?: DailyStreak; seen?: string[] }>("pg:whos-that:v2") ?? readJSON<{ streak?: DailyStreak }>("pg:whos-that:v1");
  return { ...NEW_SAVED, streak: old?.streak ?? NEW_STREAK, seen: (old as { seen?: string[] } | null)?.seen ?? [] };
}

/** The streak as it stands today: one that missed yesterday's daily shows as 0. */
export const liveStreak = (s: DailyStreak, puzzle: number) =>
  s.lastCompleted !== null && s.lastCompleted >= puzzle - 1 ? s.currentStreak : 0;

/** How the player likes to answer in free play, typed or picked from four: one choice for every Guess section. */
const ANSWER_KEY = "pg:guess:answer:v1";
export const loadAnswerMode = (): AnswerMode => parseAnswerMode(readJSON<string>(ANSWER_KEY));
export const saveAnswerMode = (mode: AnswerMode) => writeJSON(ANSWER_KEY, mode);

/** Free-play rounds started today, one count for every Guess section. */
const PRACTICE_KEY = "pg:guess:practice:v1";
export const loadPractice = (): Practice | null => parsePractice(readJSON<unknown>(PRACTICE_KEY));
export const savePractice = (practice: Practice) => writeJSON(PRACTICE_KEY, practice);
