/*
 * Shared rules for every Guess section: reading filters from links, the
 * niche a round belongs to, drawing rounds, the Daily Ten and challenge
 * links. Pure, no browser or server APIs.
 */

import { mulberry32 } from "../../lib/daily.ts";
import { byLevel, facetCounts, matchesFilter, type FacetFilter, type Facets, type Level } from "../../lib/guess/filters.ts";
import { ROUND } from "../../lib/guess/scoring.ts";
import type { FacetOption, GuessSetup } from "./setups.ts";

export type { Level };

/** What the player picked in free play: values per facet (OR within a facet, AND across) and a difficulty. */
export type Choice = { facets: FacetFilter; level: Level };

/** Wrong guesses allowed per clue. */
export const MAX_GUESSES = 3;

export type Credit = { artist: string; license: string; licenseUrl: string; source: string };
/** What the browser gets while playing: no name, no credit (a photo's file name often contains the name). */
export type Hidden = { id: string; image: string };
/** What the browser gets once a clue is over. `tag` is a short description such as "Singer · Korean". */
export type Revealed = Hidden & { name: string; tag: string; credit: Credit };

export const EVERYONE: Choice = { facets: {}, level: "normal" };

export const LEVELS: { id: Level; label: string; note: string }[] = [
  { id: "easy", label: "Easy", note: "The easiest third of your mix" },
  { id: "normal", label: "Normal", note: "Everyone in your mix" },
  { id: "hard", label: "Hard", note: "The harder half of your mix" },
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
  const level = LEVELS.find((l) => l.id === q.get("level"))?.id ?? "normal";
  return { facets, level };
}

/** The link form of a choice, in a fixed order so the same choice always gives the same text. */
export function choiceQuery(setup: GuessSetup, c: Choice): string {
  const q = new URLSearchParams();
  for (const f of setup.facets) {
    const values = c.facets[f.id];
    if (values?.length) q.set(f.id, [...values].sort().join(","));
  }
  if (c.level !== "normal") q.set("level", c.level);
  return q.toString();
}

/**
 * The niche a round was played in: the section and its filters, without
 * difficulty. Plays are counted per niche, so a clue gets its own rating
 * inside "Football + Europe" once enough people play that mix.
 */
export function nicheKey(setup: GuessSetup, c: Pick<Choice, "facets">): string {
  const q = choiceQuery(setup, { facets: c.facets, level: "normal" });
  return q ? `${setup.slug}?${q}` : setup.slug;
}

/** The library filter for a choice: the section's base, the player's filters, and the limits for facets left open. */
export function libraryFilter(setup: GuessSetup, c: Pick<Choice, "facets">): FacetFilter {
  const out: FacetFilter = { ...setup.base };
  for (const [facet, values] of Object.entries(c.facets)) if (values.length) out[facet] = values;
  if (setup.unfiltered && !Object.values(c.facets).some((v) => v.length)) Object.assign(out, setup.unfiltered);
  return out;
}

const labelOf = (setup: GuessSetup, facet: string, value: string) =>
  setup.facets.find((f) => f.id === facet)?.options?.find((o) => o.id === value)?.label ?? value;

/** "Football + Tennis · Europe · Hard", or "Everyone". */
export function describe(setup: GuessSetup, c: Choice): string {
  const parts = setup.facets.filter((f) => c.facets[f.id]?.length).map((f) => c.facets[f.id].map((v) => labelOf(setup, f.id, v)).join(" + "));
  if (c.level !== "normal") parts.push(LEVELS.find((l) => l.id === c.level)!.label);
  return parts.join(" · ") || "Everyone";
}

/** Clues matching the choice's filters, before difficulty. */
export const matching = <T extends Item>(items: T[], setup: GuessSetup, c: Pick<Choice, "facets">) => {
  const filter = libraryFilter(setup, c);
  return items.filter((x) => matchesFilter(x.facets, filter));
};

/** The pool a round is drawn from. Difficulty is relative to the filtered pool (see byLevel). */
export const poolFor = <T extends Item>(items: T[], setup: GuessSetup, c: Choice) => byLevel(matching(items, setup, c), c.level);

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

/** FNV-1a hash of a string, for seeds. */
export function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** The section's Daily Ten: everyone in the section, normal difficulty, the same set for everyone that day. */
export const dailyRound = <T extends Item>(items: T[], setup: GuessSetup, day: number) =>
  pickRound(poolFor(items, setup, EVERYONE), setup, EVERYONE, mulberry32(hash(`guess:${setup.slug}:daily:${day}`)));

/** Pool sizes for the menu: the whole mix, and each value of each facet holding the other filters fixed. */
export function menuCounts<T extends Item>(items: T[], setup: GuessSetup, c: Choice) {
  const base = items.filter((x) => matchesFilter(x.facets, setup.base));
  const facets: Record<string, Record<string, number>> = {};
  for (const f of setup.facets) {
    // Counted as if this facet were picked: the "nothing picked" limit
    // (well-known people only) doesn't apply once any choice is made.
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

/* ---------- Challenge links ---------- */

/**
 * A challenge carries the round itself in the link: the filters, the exact
 * clues (photo ids, which don't give the answers away) and the sender's
 * score. Nothing is stored on a server.
 */
export type Challenge = { ids: string[]; score: number | null };

const CLUE_ID = /^[A-Za-z0-9_-]{1,48}$/;

export function challengeQuery(setup: GuessSetup, c: Choice, ch: Challenge): string {
  const q = new URLSearchParams(choiceQuery(setup, c));
  q.set("vs", ch.ids.join("."));
  if (ch.score !== null) q.set("beat", String(ch.score));
  return q.toString();
}

export function parseChallenge(q: URLSearchParams): Challenge | null {
  const raw = q.get("vs");
  if (!raw) return null;
  const ids = [...new Set(raw.split("."))].filter((id) => CLUE_ID.test(id)).slice(0, ROUND);
  if (!ids.length) return null;
  const beat = Number(q.get("beat"));
  return { ids, score: q.has("beat") && Number.isInteger(beat) && beat >= 0 && beat <= 100_000 ? beat : null };
}

/* ---------- Revealing a photo ---------- */

/**
 * How a photo comes into view while the clock runs:
 *   blur-zoom  starts blurred and zoomed in; sharpens and pulls back over ~10s
 *   blur       the whole photo, sharpening from blurred to clear in ~6s
 *   instant    sharp from the start: pure recognition and typing speed
 *   flash      shown in flashes that get longer (0.3s, 0.6s, 1.2s, 2.4s), then stays
 * Every player sees the same frame at the same second, so a synced room can use any of them.
 */
export type RevealKind = "blur-zoom" | "blur" | "instant" | "flash";

const FLASHES: [hiddenFor: number, shownFor: number][] = [
  [0.6, 0.3],
  [1, 0.6],
  [1, 1.2],
  [1, 2.4],
  [1, Infinity],
];

/** The photo's look `seconds` into a clue: blur in px, zoom factor, and whether it shows at all. */
export function revealFrame(kind: RevealKind, seconds: number, clock: number): { blur: number; zoom: number; visible: boolean } {
  if (kind === "instant") return { blur: 0, zoom: 1, visible: true };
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
