/*
 * Shared rules for every Guess section: reading filters from links, the
 * niche a round belongs to, drawing rounds, the Daily Ten and challenge
 * links. Pure, no browser or server APIs.
 */

import { mulberry32 } from "../../lib/daily.ts";
import { facetCounts, matchesFilter, type FacetFilter, type Facets, type Level } from "../../lib/guess/filters.ts";
import { isReach, PICTURE_LEVELS, type PictureLevel, type Reach } from "../../lib/guess/levels.ts";
import { ROUND, ROUND_CHOICES, SECONDS } from "../../lib/guess/scoring.ts";
import type { FacetOption, GuessSetup, ThemeSetup } from "./setups.ts";

export type { Level };

/**
 * What the player picked in free play: values per facet (OR within a facet,
 * AND across), a difficulty and the round's length. No filters at all is a
 * random mix of the whole section. `home` is the player's own region, from
 * their browser's time zone: never in links, it only steers which regional
 * pictures an unfiltered round may use (see poolFor).
 */
export type Choice = { facets: FacetFilter; level: Level; count: number; home?: Exclude<Reach, "global"> };

/** Wrong guesses allowed per clue. */
export const MAX_GUESSES = 3;

export type Credit = { artist: string; license: string; licenseUrl: string; source: string };
/**
 * What the browser gets while playing: no name, no credit (a photo's file
 * name often contains the name). A photo-ladder clue (Guess the Country) also
 * lists its photos in order, hardest first; `image` is the first of them.
 */
/** `tiles`: a logo, shown flat under tiles that lift step by step (Guess the Brand) instead of zooming. */
export type Hidden = { id: string; image: string; steps?: string[]; focus?: Focus; tiles?: true; options?: string[] };
/**
 * Where a zoom reveal starts, as fractions of the photo's width and height
 * from the top left: [0.5, 0.5] is the centre. Shows nothing about the answer.
 */
export type Focus = [x: number, y: number];
/** One photo of a ladder once the clue is over: its kind ("street", "food", "flag"…) and credit. */
export type StepPhoto = { id: string; image: string; kind: string; credit: Credit };
/** What the browser gets once a clue is over. `tag` is a short description such as "Singer · Korean". */
export type Revealed = Omit<Hidden, "steps"> & { name: string; tag: string; credit: Credit; steps?: StepPhoto[] };

export const EVERYONE: Choice = { facets: {}, level: "mix", count: ROUND };

export type LevelSetup = { id: Level; label: string; note: string };

/** The difficulty choices, the same in every section. Each picture has one level (see src/features/guess/levels.ts). */
export const LEVELS: LevelSetup[] = [
  { id: "mix", label: "Mix", note: "Easy and Medium pictures; every level once you pick a filter" },
  { id: "easy", label: "Easy", note: "Pictures almost everyone knows" },
  { id: "medium", label: "Medium", note: "Well known, but not to everyone" },
  { id: "hard", label: "Hard", note: "For fans and experts" },
];

/** A clue as the round picker sees it. `rating` is the contextual difficulty (higher is harder). */
export type Item = { id: string; answerId: string; facets: Facets; rating: number };

const MAX_VALUES = 20;
const clean = (v: string) => v.trim().slice(0, 60);

/** Filters from a link, keeping only facets the section offers and, where it lists them, known values. */
export function parseChoice(setup: GuessSetup, q: URLSearchParams): Choice {
  const facets: FacetFilter = {};
  for (const f of setup.facets) {
    const raw = q.get(f.id);
    if (!raw) continue;
    const allowed = f.options?.map((o) => o.id);
    const values = [...new Set(raw.split(",").map(clean).filter(Boolean))].filter((v) => !allowed || allowed.includes(v)).slice(0, MAX_VALUES);
    if (values.length) facets[f.id] = values.sort();
  }
  const level = levelsFor(setup).find((l) => l.id === q.get("level"))?.id ?? "mix";
  const count = ROUND_CHOICES.find((n) => String(n) === q.get("n")) ?? ROUND;
  const home = q.get("home");
  return { facets, level, count, ...(isReach(home) && home !== "global" ? { home } : {}) };
}

/** The link form of a choice, in a fixed order so the same choice always gives the same text. */
export function choiceQuery(setup: GuessSetup, c: Choice): string {
  const q = new URLSearchParams();
  for (const f of setup.facets) {
    const values = c.facets[f.id];
    if (values?.length) q.set(f.id, [...values].sort().join(","));
  }
  if (c.level !== "mix") q.set("level", c.level);
  if (c.count !== ROUND) q.set("n", String(c.count));
  return q.toString();
}

/**
 * The niche a round was played in: the section and its filters, without
 * difficulty. Plays are counted per niche, so a clue gets its own rating
 * inside "Football + Europe" once enough people play that mix.
 */
export function nicheKey(setup: GuessSetup, c: Pick<Choice, "facets">): string {
  const q = choiceQuery(setup, { facets: c.facets, level: "mix", count: ROUND });
  return q ? `${setup.slug}?${q}` : setup.slug;
}

/** The library filter for a choice: the section's base, the player's filters, and the limits for facets left open. */
export function libraryFilter(setup: GuessSetup, c: Pick<Choice, "facets">): FacetFilter {
  const out: FacetFilter = { ...setup.base };
  for (const [facet, values] of Object.entries(c.facets)) if (values.length) out[facet] = values;
  for (const u of setup.whileUnpicked ?? []) if (!c.facets[u.facet]?.length) Object.assign(out, u.add);
  return out;
}

const labelOf = (setup: GuessSetup, facet: string, value: string) =>
  setup.facets.find((f) => f.id === facet)?.options?.find((o) => o.id === value)?.label ?? value;

/** "Football + Tennis · Europe · Hard", or "Everyone". */
export function describe(setup: GuessSetup, c: Choice): string {
  const parts = setup.facets.filter((f) => c.facets[f.id]?.length).map((f) => c.facets[f.id].map((v) => labelOf(setup, f.id, v)).join(" + "));
  if (c.level !== "mix") parts.push(levelsFor(setup).find((l) => l.id === c.level)?.label ?? c.level);
  return parts.join(" · ") || (setup.allLabel ?? "Everyone");
}

/** Clues matching the choice's filters, before difficulty. */
export const matching = <T extends Item>(items: T[], setup: GuessSetup, c: Pick<Choice, "facets">) => {
  const filter = libraryFilter(setup, c);
  return items.filter((x) => matchesFilter(x.facets, filter));
};

/** The difficulty choices a section offers, with its own words where it has them ("Geography nerd"). */
export const levelsFor = (setup: GuessSetup): LevelSetup[] => LEVELS.map((l) => ({ ...l, ...setup.levelLabels?.[l.id] }));

/** A picture's level and region tag, which the server adds to its facets (see src/features/guess/levels.ts). */
export const levelOf = (x: Pick<Item, "facets">) => x.facets.level?.[0] ?? "medium";
export const reachOf = (x: Pick<Item, "facets">) => x.facets.reach?.[0] ?? "global";

/** A narrowing that would leave fewer answers than this is skipped, so a small section still fills its rounds. */
export const MIN_POOL = 30;

const answerCount = (xs: Item[]) => new Set(xs.map((x) => x.answerId)).size;
/** Keeps what passes `keep`, unless that leaves too little to play. */
const narrow = <T extends Item>(xs: T[], keep: (x: T) => boolean) => {
  const kept = xs.filter(keep);
  return answerCount(kept) >= MIN_POOL ? kept : xs;
};

/** Whether the player picked any filter. */
export const picked = (c: Pick<Choice, "facets">) => Object.values(c.facets).some((v) => v.length);

/**
 * The pool a round is drawn from: the filters, then the level. Picking Easy,
 * Medium or Hard plays only pictures of that level. Mix, the default, plays
 * Easy and Medium pictures until the player picks a filter, which opens
 * every level (a fan picking one club wants all its players). With no filter
 * picked, a round also leans to the player's own region: global pictures
 * plus their region's, leaving out pictures known only elsewhere. Region
 * themes (Korea, Japanese food…) are filters, so they open everything.
 */
export const poolFor = <T extends Item>(items: T[], setup: GuessSetup, c: Choice) => {
  let pool = matching(items, setup, c);
  if (c.level !== "mix") pool = pool.filter((x) => levelOf(x) === c.level);
  if (picked(c)) return pool;
  if (c.level === "mix") pool = narrow(pool, (x) => levelOf(x) !== "hard");
  return narrow(pool, (x) => reachOf(x) === "global" || reachOf(x) === c.home);
};

/** One clue per answer: an answer with several photos appears once, through its first. */
const onePerAnswer = <T extends Item>(items: T[]) => {
  const seen = new Set<string>();
  return items.filter((x) => !seen.has(x.answerId) && seen.add(x.answerId));
};

/**
 * Draws a round. The section's caps spread it out (no more than three
 * singers, four Premier League players…) unless the player filtered that
 * facet, and clues in `seen` (played recently) are only used if the pool
 * runs short. Caps relax one at a time when the pool can't fill the round.
 */
export function pickRound<T extends Item>(pool: T[], setup: GuessSetup, c: Pick<Choice, "facets">, rand: () => number, seen: ReadonlySet<string> = new Set(), count = ROUND): T[] {
  const sorted = [...pool].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = sorted.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  }
  const order = onePerAnswer([...sorted.filter((x) => !seen.has(x.id)), ...sorted.filter((x) => seen.has(x.id))]);
  const caps = setup.caps.filter((cap) => !c.facets[cap.facet]?.length);
  const out: T[] = [];
  const taken = new Set<string>();
  const used = new Map<string, number>();
  const key = (facet: string, value: string) => `${facet}\u0000${value}`;
  const fits = (x: T, active: typeof caps) => active.every((cap) => (x.facets[cap.facet] ?? []).every((v) => (used.get(key(cap.facet, v)) ?? 0) < cap.max));
  for (let relaxed = 0; relaxed <= caps.length; relaxed++) {
    const active = caps.slice(relaxed);
    for (const x of order) {
      if (out.length >= count) break;
      if (taken.has(x.id) || !fits(x, active)) continue;
      out.push(x);
      taken.add(x.id);
      for (const cap of caps) for (const v of x.facets[cap.facet] ?? []) used.set(key(cap.facet, v), (used.get(key(cap.facet, v)) ?? 0) + 1);
    }
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * A free-play round climbs: Easy pictures first and Hard ones last, keeping
 * the draw's order within each level, so every round ends on its toughest
 * (and the Final, worth double, is one of them). Unknown levels count as Medium.
 */
export function easyFirst<T extends Item>(items: T[]): T[] {
  const rank = (x: T) => {
    const i = PICTURE_LEVELS.indexOf(x.facets.level?.[0] as PictureLevel);
    return i < 0 ? 1 : i;
  };
  return items
    .map((x, i) => ({ x, i }))
    .sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i)
    .map(({ x }) => x);
}

/** FNV-1a hash of a string, for seeds. */
export function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** The section's Daily Ten: Easy and Medium pictures known worldwide, the same set for everyone that day. */
export const dailyRound = <T extends Item>(items: T[], setup: GuessSetup, day: number) =>
  pickRound(poolFor(items, setup, EVERYONE), setup, EVERYONE, mulberry32(hash(`guess:${setup.slug}:daily:${day}`)));

/** Pool sizes for the menu: the whole mix, and each value of each facet holding the other filters fixed. */
export function menuCounts<T extends Item>(items: T[], setup: GuessSetup, c: Choice) {
  const base = items.filter((x) => matchesFilter(x.facets, setup.base));
  const facets: Record<string, Record<string, number>> = {};
  for (const f of setup.facets) {
    // Counted as if this facet were picked: the "nothing picked" limits
    // (no Hard pictures in Mix, the lean to the home region) don't apply once any choice is made.
    const others = libraryFilter(setup, { facets: { ...c.facets, [f.id]: ["picked"] } });
    facets[f.id] = facetCounts(base, others, f.id);
  }
  return { pool: onePerAnswer(poolFor(items, setup, c)).length, facets };
}

/** Facet values in menu order: the setup's fixed options, or the library's values by size. */
export function optionsFor(setup: GuessSetup, facet: string, counts: Record<string, number> = {}): FacetOption[] {
  const f = setup.facets.find((x) => x.id === facet);
  if (f?.options) return f.options;
  return Object.entries(counts)
    .sort((a, b) => (f?.byName ? 0 : b[1] - a[1]) || a[0].localeCompare(b[0]))
    .map(([id]) => ({ id, label: id }));
}

/* ---------- The themed picker ---------- */

/** A filter choice the picker can offer: one value of one facet. */
export type PickOption = FacetOption & { facet: string };

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Search over every filter a section offers: a value matches when each typed
 * word starts a word of its label, note or theme ("kit" finds Kitchen &
 * cooking; "home" finds everything in the Home theme). Best matches first,
 * at most `limit`.
 */
export function searchOptions(setup: GuessSetup, text: string, counts: Record<string, Record<string, number>> = {}, limit = 12): PickOption[] {
  const words = fold(text).split(" ").filter(Boolean);
  if (!words.length) return [];
  const out: { o: PickOption; score: number }[] = [];
  for (const f of setup.facets) {
    for (const o of optionsFor(setup, f.id, counts[f.id])) {
      const theme = themeOf(setup, f.id, o.id)?.label ?? "";
      const label = fold(o.label).split(" ");
      const rest = fold(`${o.note ?? ""} ${theme} ${f.label}`).split(" ");
      let score = 0;
      for (const w of words) {
        if (label.some((x) => x.startsWith(w))) score += label[0].startsWith(w) ? 3 : 2;
        else if (rest.some((x) => x.startsWith(w))) score += 1;
        else {
          score = -1;
          break;
        }
      }
      if (score > 0) out.push({ o: { ...o, facet: f.id }, score });
    }
  }
  return out
    .sort((a, b) => b.score - a.score || a.o.label.localeCompare(b.o.label))
    .slice(0, limit)
    .map((x) => x.o);
}

/** The quick picks on show: `n` of the section's, rotating each day (and with `shift`, on every refresh of the menu). */
export function quickPicksFor(setup: GuessSetup, day: number, n = 4, shift = 0) {
  const all = setup.quickPicks ?? [];
  if (all.length <= n) return all;
  const start = (((day * n + shift) % all.length) + all.length) % all.length;
  return Array.from({ length: n }, (_, i) => all[(start + i) % all.length]);
}

/** A theme's chips as facet and value: "sport=Tennis" names another facet than the theme's own. */
export function themeChips(theme: ThemeSetup): { facet: string; value: string }[] {
  return theme.values.map((v) => {
    const at = v.indexOf("=");
    return at < 0 ? { facet: theme.facet, value: v } : { facet: v.slice(0, at), value: v.slice(at + 1) };
  });
}

/** The theme a facet value belongs to, if any. */
export const themeOf = (setup: GuessSetup, facet: string, value: string) =>
  setup.themes?.find((t) => themeChips(t).some((c) => c.facet === facet && c.value === value));

/* ---------- Challenge links ---------- */

/**
 * A challenge carries the round itself in the link: the filters, the exact
 * clues (photo ids, which don't give the answers away) and the sender's
 * score. Nothing is stored on a server.
 */
export type Challenge = { ids: string[]; score: number | null; answer?: AnswerMode };

/** A clue id: a photo's id, or a ladder's photo ids joined by "_" (see ladderId). */
const CLUE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function challengeQuery(setup: GuessSetup, c: Choice, ch: Challenge): string {
  const q = new URLSearchParams(choiceQuery(setup, c));
  q.set("vs", ch.ids.join("."));
  if (ch.score !== null) q.set("beat", String(ch.score));
  if (ch.answer === "pick") q.set("ans", "pick");
  return q.toString();
}

export function parseChallenge(q: URLSearchParams): Challenge | null {
  const raw = q.get("vs");
  if (!raw) return null;
  const ids = [...new Set(raw.split("."))].filter((id) => CLUE_ID.test(id)).slice(0, Math.max(...ROUND_CHOICES));
  if (!ids.length) return null;
  const beat = Number(q.get("beat"));
  return { ids, score: q.has("beat") && Number.isInteger(beat) && beat >= 0 && beat <= 100_000 ? beat : null, answer: parseAnswerMode(q.get("ans")) };
}

/* ---------- Answer modes ---------- */

/**
 * How a solo round or a challenge is answered: typed in full, or picked from
 * four names. The Daily and live rooms are always typed.
 */
export type AnswerMode = "typed" | "pick";

/** Names shown in a pick round: the answer and three lookalikes. */
export const PICK_OPTIONS = 4;

export const parseAnswerMode = (v: unknown): AnswerMode => (v === "pick" ? "pick" : "typed");

/** A possible answer for a pick round: an answer's name with what makes a decoy look alike. */
export type PickCandidate = { answerId: string; name: string; tag: string; gender?: string; level?: string; rating: number };

/**
 * The four names for one clue: its answer plus three decoys that look like
 * it, ranked by same gender (people), same tag (sport, continent, food
 * type…), same level and a close difficulty, with a little seeded jitter.
 * The same clue in the same mix always gets the same four, in the same
 * order (a challenge's friend sees what the sender saw). Names are shown
 * without "(footballer)"-style notes.
 */
type Scored = { c: PickCandidate; i: number; score: number };

/** Whether at least `n` different names are among these. */
function distinctNames(xs: Scored[], n: number): boolean {
  const seen = new Set<string>();
  for (const { c } of xs) if (seen.add(c.name.toLowerCase()).size >= n) return true;
  return false;
}

/**
 * Candidates from closest to furthest (ties in list order). Only the first
 * few are ever needed, so the closest 32 are picked in one pass, and the
 * rest are sorted only if a round somehow runs past them.
 */
function* closest(xs: Scored[]): Generator<Scored> {
  const before = (a: Scored, b: Scored) => a.score > b.score || (a.score === b.score && a.i < b.i);
  const TOP = 32;
  const top: Scored[] = [];
  for (const x of xs) {
    if (top.length === TOP && !before(x, top[TOP - 1])) continue;
    let at = top.length === TOP ? TOP - 1 : top.length;
    while (at > 0 && before(x, top[at - 1])) at--;
    top.splice(at, 0, x);
    if (top.length > TOP) top.pop();
  }
  yield* top;
  if (xs.length <= TOP) return;
  const shown = new Set(top);
  yield* xs.filter((x) => !shown.has(x)).sort((a, b) => b.score - a.score || a.i - b.i);
}

export function pickOptions(answer: PickCandidate, candidates: PickCandidate[], seed: string): string[] {
  const shown = (n: string) => n.replace(/\s*\(.*\)$/, "");
  const key = (n: string) => shown(n).toLowerCase();
  const taken = new Set([key(answer.name)]);
  const close = (c: PickCandidate) =>
    (answer.gender && c.gender === answer.gender ? 8 : 0) + (c.tag === answer.tag ? 4 : 0) + (c.level === answer.level ? 1 : 0) - Math.abs(c.rating - answer.rating) / 400;
  const rand = mulberry32(hash(`pick:${seed}`));
  // A little seeded jitter, so the same lookalikes don't always come up together.
  // Plain code-unit order: the same everywhere, and far cheaper than localeCompare over a few thousand names.
  const scored = candidates
    .filter((c) => c.answerId !== answer.answerId)
    .sort((a, b) => (a.answerId < b.answerId ? -1 : a.answerId > b.answerId ? 1 : 0))
    .map((c, i) => ({ c, i, score: close(c) + rand() * 1.5 }));
  // Never a decoy of another gender while enough of the same one remain.
  const sameGender = answer.gender ? scored.filter(({ c }) => c.gender === answer.gender) : scored;
  const usable = distinctNames(sameGender, PICK_OPTIONS - 1) ? sameGender : scored;
  const near: PickCandidate[] = [];
  for (const { c } of closest(usable)) {
    if (near.length >= PICK_OPTIONS - 1) break;
    if (taken.has(key(c.name))) continue;
    taken.add(key(c.name));
    near.push(c);
  }
  const out = [answer, ...near].map((c) => shown(c.name));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ---------- Photo ladders (Guess the Country) ---------- */

/**
 * A ladder is one answer shown through several photos, hardest first: say a
 * street scene, a dish, a landmark, then the flag. A new photo joins every
 * few seconds, and answering on an earlier photo scores more.
 */
export type LadderSetup = {
  /** Photo kinds that can fill each step, hardest step first. */
  steps: string[][];
  /** Seconds each photo is on screen before the next joins. */
  stepSeconds: number;
};

/** A photo the ladder builder can pick from. */
export type LadderPhoto = { id: string; answerId: string; kind: string };

/** Photo ids are hex hashes, so "_" safely joins them into one clue id. */
export const ladderId = (photos: { id: string }[]) => photos.map((p) => p.id).join("_");
export const ladderPhotoIds = (id: string) => id.split("_").filter(Boolean);

/** Seconds on the clock for a clue in this section. */
export const clockFor = (setup: GuessSetup) => {
  const p = pacingFor(setup);
  return p ? p.steps * p.stepSeconds : SECONDS;
};

/**
 * A section whose clue moves on in steps (a photo ladder, or a zoom that
 * pulls back in jumps): how many steps and how long each lasts. Points then
 * go by the step answered on (STEP_TIERS) rather than by seconds. null for
 * a section scored on speed.
 */
export function pacingFor(setup: GuessSetup): { steps: number; stepSeconds: number } | null {
  const { ladder, zoom } = setup.clue;
  if (ladder) return { steps: ladder.steps.length, stepSeconds: ladder.stepSeconds };
  if (setup.clue.reveal === "zoom" && zoom?.steps) return { steps: zoom.steps, stepSeconds: zoom.seconds / zoom.steps };
  return null;
}

/** The step (1, 2…) on screen `seconds` into a clue: a ladder's photo, or a stepped zoom's level. */
export const stepAt = (pace: { steps: number | unknown[]; stepSeconds: number }, seconds: number) =>
  Math.min(typeof pace.steps === "number" ? pace.steps : pace.steps.length, Math.max(1, Math.floor(Math.max(0, seconds) / pace.stepSeconds) + 1));

/**
 * Picks one photo per step for one answer. Each step takes a random photo of
 * its kinds, preferring photos not in `seen`; a step with none left borrows
 * from the steps around it (harder kinds first), so a country with fewer
 * photos still gets a full ladder. The last step must be one of its own
 * kinds (a flag or map), since it's the one most players need. Returns
 * fewer photos than steps only when the answer has too few.
 */
export function buildLadder<T extends LadderPhoto>(photos: T[], ladder: LadderSetup, rand: () => number, seen: ReadonlySet<string> = new Set()): T[] {
  const sorted = [...photos].sort((a, b) => a.id.localeCompare(b.id));
  const used = new Set<string>();
  const take = (kinds: string[]) => {
    const fits = sorted.filter((p) => !used.has(p.id) && kinds.includes(p.kind));
    const fresh = fits.filter((p) => !seen.has(p.id));
    const from = fresh.length ? fresh : fits;
    if (!from.length) return null;
    const p = from[Math.floor(rand() * from.length)];
    used.add(p.id);
    return p;
  };
  const last = ladder.steps.length - 1;
  const out: (T | null)[] = ladder.steps.map(() => null);
  // The last step first, so an earlier step can't borrow the only flag.
  out[last] = take(ladder.steps[last]);
  for (let i = 0; i < last; i++) out[i] = take(ladder.steps[i]);
  // Empty steps borrow: from the nearest steps, harder side first.
  for (let i = 0; i < last; i++) {
    if (out[i]) continue;
    for (let d = 1; d <= last && !out[i]; d++) {
      for (const j of [i - d, i + d]) {
        if (j < 0 || j > last || out[i]) continue;
        out[i] = take(ladder.steps[j]);
      }
    }
  }
  return out.filter((p): p is T => p !== null);
}

/* ---------- Revealing a photo ---------- */

/**
 * How a photo comes into view while the clock runs:
 *   blur-zoom  starts blurred and zoomed in; sharpens and pulls back over ~10s
 *   blur       the whole photo, sharpening from blurred to clear in ~6s
 *   instant    sharp from the start: pure recognition and typing speed
 *   flash      shown in flashes that get longer (0.3s, 0.6s, 1.2s, 2.4s), then stays
 *   ladder     several photos of the answer, one joining every few seconds (see LadderSetup)
 *   zoom       sharp, but starting close in on a detail and pulling back to the whole photo (see ZoomSetup)
 * Every player sees the same frame at the same second, so a synced room can use any of them.
 */
export type RevealKind = "blur-zoom" | "blur" | "instant" | "flash" | "ladder" | "zoom";

/**
 * A zoom reveal (Guess the Animal, Guess the Object): the photo starts
 * `from` times enlarged around the photo's focus point and pulls back to the
 * whole photo over `seconds`. With `steps` it pulls back in that many jumps,
 * the last being the whole photo, and points go by the step answered on;
 * without, it pulls back smoothly and points go by speed.
 */
export type ZoomSetup = { from: number; seconds: number; steps?: number };

/**
 * The zoom factor `seconds` into a clue. Each step (or moment) divides the
 * zoom by the same ratio, so the view widens at an even pace to the eye.
 */
export function zoomAt(z: ZoomSetup, seconds: number): number {
  const from = Math.max(1, z.from);
  if (z.steps && z.steps > 1) {
    const step = stepAt({ steps: z.steps, stepSeconds: z.seconds / z.steps }, seconds);
    return from ** (1 - (step - 1) / (z.steps - 1));
  }
  const t = Math.min(1, Math.max(0, seconds) / Math.max(0.1, z.seconds));
  return from ** (1 - t);
}

/** Tiles over a logo clue: a TILE_GRID × TILE_GRID grid. */
export const TILE_GRID = 4;

/**
 * Which tiles over a logo are lifted at a step (1 = first): an even share
 * more each step, all of them on the last, in an order fixed by the clue's
 * id so every player (and a live room) sees the same pattern.
 */
export function tilesOpen(id: string, step: number, steps: number): Set<number> {
  const n = TILE_GRID * TILE_GRID;
  const rand = mulberry32(hash(`tiles:${id}`));
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const s = Math.min(steps, Math.max(1, Math.round(step)));
  return new Set(order.slice(0, Math.round((n * s) / Math.max(1, steps))));
}

/** CSS transform-origin for a photo's focus point (the centre if it has none). */
export const focusOrigin = (focus?: Focus) => (focus ? `${(focus[0] * 100).toFixed(1)}% ${(focus[1] * 100).toFixed(1)}%` : "50% 50%");

const FLASHES: [hiddenFor: number, shownFor: number][] = [
  [0.6, 0.3],
  [1, 0.6],
  [1, 1.2],
  [1, 2.4],
  [1, Infinity],
];

/** The photo's look `seconds` into a clue: blur in px, zoom factor, and whether it shows at all. `zoom`: the section's zoom setup, for kind "zoom". */
export function revealFrame(kind: RevealKind, seconds: number, clock: number, zoom?: ZoomSetup): { blur: number; zoom: number; visible: boolean } {
  if (kind === "zoom") return { blur: 0, zoom: zoom ? zoomAt(zoom, seconds) : 1, visible: true };
  // A ladder shows each photo sharp; the photos themselves are the clues.
  if (kind === "instant" || kind === "ladder") return { blur: 0, zoom: 1, visible: true };
  if (kind === "flash") {
    let t = seconds;
    for (const [hidden, shown] of FLASHES) {
      if (t < hidden) return { blur: 0, zoom: 1, visible: false };
      t -= hidden;
      if (t < shown) return { blur: 0, zoom: 1, visible: true };
      t -= shown;
    }
    return { blur: 0, zoom: 1, visible: true };
  }
  const span = kind === "blur" ? 6 : clock * 0.68;
  const fog = 1 - Math.min(1, Math.max(0, seconds) / span);
  return { blur: fog * 22, zoom: kind === "blur-zoom" ? 1 + fog * 0.9 : 1, visible: true };
}
