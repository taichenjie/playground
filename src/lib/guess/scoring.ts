/*
 * Speed-tier scoring, shared by every Guess section. Pure.
 */

/** Seconds on the clock for each clue. */
export const SECONDS = 15;
/** Clues in a Daily Ten, and a free-play round unless the player picks another length. */
export const ROUND = 10;
/** Round lengths a player can pick in free play. */
export const ROUND_CHOICES = [5, 10, 20] as const;

/**
 * typed: what the player entered for the guess that counted; forgiven: accepted despite a typo.
 * step: in a photo-ladder section (Guess the Country), the photo (1 to 4) on screen when they answered.
 */
export type Answer = {
  correct: boolean;
  seconds: number;
  hint: boolean;
  guesses: number;
  typed?: string;
  forgiven?: boolean;
  step?: number;
  picked?: true;
  /** Solo rounds: the points multiplier this answer played for (see bonusFor). */
  bonus?: number;
};

export type TierId = "lightning" | "blazing" | "quick" | "steady" | "close" | "buzzer" | "photo1" | "photo2" | "photo3" | "photo4" | "missed";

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

/**
 * Tiers for a photo ladder (Guess the Country): four photos from hardest to
 * easiest, and the photo you answer on sets the points. `within` is the
 * photo's number.
 */
export const STEP_TIERS: Tier[] = [
  { id: "photo1", label: "First photo", icon: "⚡", within: 1, points: 250, color: "#ffc53d", ink: "#141414", square: "🟨" },
  { id: "photo2", label: "Second photo", icon: "🔥", within: 2, points: 190, color: "#ff8a3d", ink: "#141414", square: "🟧" },
  { id: "photo3", label: "Third photo", icon: "✦", within: 3, points: 140, color: "#a78bfa", ink: "#141414", square: "🟪" },
  { id: "photo4", label: "Last photo", icon: "●", within: 4, points: 100, color: "#4ea8ff", ink: "#141414", square: "🟦" },
];

/** The tier for an answer time (or for the clock right now, while playing). */
export const tierAt = (seconds: number) => TIERS.find((t) => seconds <= t.within) ?? TIERS.at(-1)!;

/** The tier for a ladder photo (1 to 4). */
export const tierAtStep = (step: number, labels?: string[]) => withLabels(labels)[Math.min(STEP_TIERS.length, Math.max(1, Math.round(step))) - 1];

/** The step tiers under a section's own names ("Closest view"… for a zoom), or as they are. */
const withLabels = (labels?: string[]) => (labels ? STEP_TIERS.map((t, i) => ({ ...t, label: labels[i] ?? t.label })) : STEP_TIERS);

export const tierFor = (a: Answer) => (!a.correct ? MISSED : a.step ? tierAtStep(a.step) : tierAt(a.seconds));

/** The tiers a section plays with: speed tiers, or photo tiers for a ladder. */
export const tiersFor = (ladder: boolean, labels?: string[]) => (ladder ? withLabels(labels) : TIERS);

/** The tier's points; a hint halves them, and so does picking from four names instead of typing. A bonus multiplies the result. */
export function pointsFor(a: Answer) {
  if (!a.correct) return 0;
  const p = tierFor(a).points;
  return (a.hint || a.picked ? Math.round(p / 2) : p) * (a.bonus ?? 1);
}

/** Right answers in a row that start a combo. */
export const COMBO_AFTER = 3;

/** Whether the answers so far end in a combo: COMBO_AFTER or more right in a row. */
export function onCombo(before: Answer[]) {
  let run = 0;
  for (let i = before.length - 1; i >= 0 && before[i].correct; i--) run++;
  return run >= COMBO_AFTER;
}

/**
 * Solo rounds only (live rooms stay pure speed): the multiplier for the
 * answer at `index` of `total`, given the answers before it. A combo adds 1,
 * and the round's last picture, the Final, adds 1, so x1 to x3.
 */
export function bonusFor(before: Answer[], index: number, total: number) {
  return 1 + (onCombo(before) ? 1 : 0) + (total > 1 && index === total - 1 ? 1 : 0);
}

export const MAX_SCORE = ROUND * TIERS[0].points;
/** The most a round of `clues` can score. */
export const maxScore = (clues: number) => clues * TIERS[0].points;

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
