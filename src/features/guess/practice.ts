/*
 * The daily allowance of free-play (solo practice) rounds, shared by every
 * Guess section. The Daily, challenge links and live rooms don't use it.
 * Kept in the browser, so it's honour-system like the rest of the site.
 */

/** Free-play rounds a player can start each day, across all Guess sections. */
export const FREE_ROUNDS_PER_DAY = 3;

/** Rounds started on a day (the daily puzzle number, which turns at local midnight). */
export type Practice = { day: number; used: number };

/** Reads a stored allowance, ignoring anything malformed. */
export function parsePractice(value: unknown): Practice | null {
  if (!value || typeof value !== "object") return null;
  const { day, used } = value as Partial<Practice>;
  if (!Number.isInteger(day) || !Number.isInteger(used) || (used as number) < 0) return null;
  return { day: day as number, used: used as number };
}

/** Free-play rounds still open today. A new day starts with the full allowance. */
export function roundsLeft(practice: Practice | null, day: number): number {
  const used = practice?.day === day ? practice.used : 0;
  return Math.max(0, FREE_ROUNDS_PER_DAY - used);
}

/** The allowance after starting one more round today. */
export function spendRound(practice: Practice | null, day: number): Practice {
  return { day, used: (practice?.day === day ? practice.used : 0) + 1 };
}

/** "2 of 3 free rounds left today", for the menu and results. */
export function roundsLeftLabel(left: number): string {
  return left === 0 ? "No free rounds left today" : `${left} of ${FREE_ROUNDS_PER_DAY} free rounds left today`;
}
