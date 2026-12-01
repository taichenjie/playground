/*
 * Clue difficulty ratings, shared by every Guess section. Pure.
 *
 * Every clue (one photo of one answer) has a rating on a chess-style scale:
 * 1500 is a clue the average player gets about half the time; higher is
 * harder. It starts from a guess based on fame, then learns from real plays:
 * each answer nudges it towards how hard players actually found it.
 *
 * Difficulty filters are relative to the chosen pool (see byLevel in
 * filters.ts): inside "Blue Lock characters" Easy is the lowest-rated third
 * of that pool. Each niche also learns its own rating once it has enough
 * plays (see contextualRating), so the order inside a niche reflects how
 * that niche's players find each clue.
 */

/** The imaginary average player every clue is measured against. */
export const PLAYER = 1500;
/** Starting ratings span this far either side of the average. */
export const PRIOR_SPREAD = 350;

/**
 * A starting rating from fame. `percentile` is the answer's fame rank in its
 * section, 0 (least known) to 1 (most known); the best known start easiest.
 */
export const priorRating = (percentile: number) => PLAYER + PRIOR_SPREAD * (1 - 2 * Math.min(1, Math.max(0, percentile)));

/** Chance the average player names a clue of this rating. */
export const successChance = (rating: number) => 1 / (1 + 10 ** ((rating - PLAYER) / 400));

/**
 * How well a play went, 0 to 1: a miss is 0, a correct answer is worth more
 * the faster it came (1 at once, 0.5 at the buzzer). A hint halves it.
 */
export function playScore(play: { correct: boolean; seconds: number; hint: boolean }, clock = 15) {
  if (!play.correct) return 0;
  const speed = 1 - 0.5 * Math.min(1, Math.max(0, play.seconds / clock));
  return play.hint ? speed / 2 : speed;
}

/**
 * Moves a rating after one play. Early plays move it a lot, later ones less
 * (the step shrinks as plays add up), so a new clue finds its level fast
 * and an established one isn't thrown around by a single lucky guess.
 */
export function updateRating(rating: number, plays: number, score: number) {
  const k = Math.max(12, 64 / Math.sqrt(1 + plays));
  // Players did better than expected: the clue is easier than rated, so it goes down.
  return rating + k * (successChance(rating) - score);
}

/** Fame percentiles for a list, 0 (least known) to 1 (most known); ties share a value. */
export function famePercentiles(fames: number[]): number[] {
  if (fames.length <= 1) return fames.map(() => 0.5);
  const sorted = [...fames].sort((a, b) => a - b);
  return fames.map((f) => {
    const below = lowerBound(sorted, f);
    const upTo = lowerBound(sorted, f + 1e-9);
    return (below + upTo - 1) / 2 / (fames.length - 1);
  });
}

function lowerBound(xs: number[], v: number) {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Niche plays before a niche rating counts at all, and the number at which it counts fully. */
export const NICHE_MIN_PLAYS = 5;
export const NICHE_FULL_PLAYS = 20;

/**
 * A clue's difficulty for one niche (say, rounds filtered to Football). A
 * Messi photo can be easy for everyone yet relatively hard among footballers,
 * so once a niche has enough plays its own rating takes over, blending in
 * from NICHE_MIN_PLAYS to NICHE_FULL_PLAYS. Before that, the overall rating.
 */
export function contextualRating(overall: number, niche?: { rating: number; plays: number } | null) {
  if (!niche || niche.plays < NICHE_MIN_PLAYS) return overall;
  const w = Math.min(1, niche.plays / NICHE_FULL_PLAYS);
  return w * niche.rating + (1 - w) * overall;
}
