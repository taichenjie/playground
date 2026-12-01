/*
 * Speed-tier scoring, shared by every Guess section. Pure.
 */

/** Seconds on the clock for each clue. */
export const SECONDS = 15;
/** Clues in a round. */
export const ROUND = 10;

/** typed: what the player entered for the guess that counted; forgiven: accepted despite a typo. */
export type Answer = { correct: boolean; seconds: number; hint: boolean; guesses: number; typed?: string; forgiven?: boolean };

export type TierId = "lightning" | "blazing" | "quick" | "steady" | "close" | "buzzer" | "missed";

export type Tier = {
  id: TierId;
  label: string;
  icon: string;
  /** Answered within this many seconds. */
  within: number;
  points: number;
  /** Badge colour, and text colour that reads on it. */
  color: string;
  ink: string;
  /** Share-text square. */
  square: string;
};

/**
 * Speed tiers, fastest first. Points are fixed per tier so every answer shows
 * a clear +N; the colours climb like loot rarities, from grey up to gold.
 */
export const TIERS: Tier[] = [
  { id: "lightning", label: "Lightning", icon: "⚡", within: 2, points: 250, color: "#ffc53d", ink: "#141414", square: "🟨" },
  { id: "blazing", label: "Blazing", icon: "🔥", within: 4, points: 200, color: "#ff8a3d", ink: "#141414", square: "🟧" },
  { id: "quick", label: "Quick", icon: "✦", within: 6.5, points: 160, color: "#a78bfa", ink: "#141414", square: "🟪" },
  { id: "steady", label: "Steady", icon: "●", within: 9.5, points: 130, color: "#4ea8ff", ink: "#141414", square: "🟦" },
  { id: "close", label: "Close call", icon: "◐", within: 13, points: 110, color: "#3ecf8e", ink: "#141414", square: "🟩" },
  { id: "buzzer", label: "Buzzer beater", icon: "⏱", within: SECONDS, points: 100, color: "#d9d2c5", ink: "#141414", square: "⬜" },
];

export const MISSED: Tier = {
  id: "missed",
  label: "Missed",
  icon: "✕",
  within: Infinity,
  points: 0,
  color: "#141414",
  ink: "#f3ede2",
  square: "⬛",
};

/** The tier for an answer time (or for the clock right now, while playing). */
export const tierAt = (seconds: number) => TIERS.find((t) => seconds <= t.within) ?? TIERS.at(-1)!;

export const tierFor = (a: Answer) => (a.correct ? tierAt(a.seconds) : MISSED);

/** The tier's points; a hint halves them. */
export function pointsFor(a: Answer) {
  if (!a.correct) return 0;
  const p = tierAt(a.seconds).points;
  return a.hint ? Math.round(p / 2) : p;
}

export const MAX_SCORE = ROUND * TIERS[0].points;

export const scoreOf = (answers: Answer[]) => answers.reduce((s, a) => s + pointsFor(a), 0);

/** Share-text square for an answer. */
export const tile = (a: Answer) => tierFor(a).square;

const RANKS: [number, string][] = [
  [2200, "Face oracle"],
  [1700, "Paparazzi"],
  [1200, "Red-carpet regular"],
  [700, "Fan in the crowd"],
  [1, "Squinting at the screen"],
  [0, "Who are these people?"],
];

/** A title for a round's total. Sections bring their own titles, highest first, ending at 0. */
export function rankFor(score: number, ranks: [number, string][] = RANKS) {
  return (ranks.find(([min]) => score >= min) ?? ranks.at(-1)!)[1];
}

/** Round summary for the results page. */
export function summarize(answers: Answer[]) {
  const right = answers.filter((a) => a.correct);
  const times = right.map((a) => a.seconds);
  const counts = new Map<TierId, number>();
  for (const a of answers) counts.set(tierFor(a).id, (counts.get(tierFor(a).id) ?? 0) + 1);
  let best = 0;
  let run = 0;
  for (const a of answers) {
    run = a.correct ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return {
    right: right.length,
    score: scoreOf(answers),
    average: times.length ? times.reduce((s, t) => s + t, 0) / times.length : null,
    fastest: times.length ? Math.min(...times) : null,
    hints: answers.filter((a) => a.hint).length,
    bestRun: best,
    counts,
  };
}
