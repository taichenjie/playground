/*
 * What the Pixiq Daily keeps in the browser: each recent day's pictures,
 * tries and result, and the player's own record (streak, days played, best
 * rating). Nothing about other players is stored anywhere.
 */

import { advanceStreak, type DailyStreak } from "@/lib/daily";
import { readJSON, writeJSON } from "@/lib/storage";
import type { Credit } from "@/features/guess/logic";
import { DAILY, RATINGS, ratingFor, type DailyPicture, type Feedback, type Outcome } from "./logic";

/** One picture's tries. `solved`: the answer's name once named. */
export type SlotState = { tries: string[]; feedback: Feedback[]; known: Record<number, string>; solved: string | null };
export type Answer = { slot: number; name: string; tag: string; credit: Credit };
export type DayState = {
  pictures: DailyPicture[];
  /** When the clock started (ms since 1970). */
  started: number;
  slots: SlotState[];
  finished?: { seconds: number; answers: Answer[] };
};
export type Store = {
  days: Record<number, DayState>;
  streak: DailyStreak;
  /** Days finished at each rating, by label. */
  ratings: Record<string, number>;
};

const KEY = "pixiq:daily:v1";
const KEEP_DAYS = 14;

export const NEW_SLOT: SlotState = { tries: [], feedback: [], known: {}, solved: null };
const EMPTY: Store = { days: {}, streak: { played: 0, currentStreak: 0, maxStreak: 0, lastCompleted: null }, ratings: {} };

export const loadStore = (): Store => ({ ...EMPTY, ...readJSON<Partial<Store>>(KEY) });

export function saveStore(s: Store) {
  const recent = Object.keys(s.days).map(Number).sort((a, b) => b - a).slice(0, KEEP_DAYS);
  writeJSON(KEY, { ...s, days: Object.fromEntries(recent.map((d) => [d, s.days[d]])) });
}

export const outcomeOf = (s: SlotState): Outcome => (s.solved ? (s.tries.length <= 1 ? "first" : "later") : "miss");
export const isOpen = (s: SlotState) => !s.solved && s.tries.length < DAILY.tries;
export const rightCount = (d: DayState) => d.slots.filter((s) => s.solved).length;

/** The record after finishing a day: the streak moves on and the day's rating is counted. */
export function recordFinish(s: Store, day: number, right: number): Store {
  const label = ratingFor(right).label;
  return { ...s, streak: advanceStreak(s.streak, day, true), ratings: { ...s.ratings, [label]: (s.ratings[label] ?? 0) + 1 } };
}

/** The sharpest rating the player has ever had, or null before their first Daily. */
export const bestRating = (s: Store) => RATINGS.find((r) => (s.ratings[r.label] ?? 0) > 0)?.label ?? null;

/** The streak as it stands today: one that missed yesterday's Daily shows as 0. */
export const liveStreak = (s: DailyStreak, day: number) => (s.lastCompleted !== null && s.lastCompleted >= day - 1 ? s.currentStreak : 0);
