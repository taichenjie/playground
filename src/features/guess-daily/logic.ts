/*
 * The Pixiq Daily: one Daily of 6 pictures across every Guess topic, the
 * same six for everyone that day. Pure rules (no React, no server APIs):
 * which six pictures play, the letter blanks and Wordle-style letter
 * feedback, the focus rating and the share text.
 */

import { mulberry32, shuffledOrder } from "../../lib/daily.ts";
import { words } from "../../lib/guess/judge.ts";
import type { PictureLevel, Reach } from "../../lib/guess/levels.ts";

/** Pictures in a Daily, seconds on the clock and tries per picture. */
export const DAILY = { pictures: 6, seconds: 120, tries: 3 } as const;

export type Topic = "face" | "country" | "food" | "animal" | "object" | "brand" | "car";

/**
 * The topics and the Guess sections each one draws from. Car has no section
 * yet (it comes with the Faces and Car phase), so it sits out until then.
 */
export const TOPICS: { id: Topic; label: string; sections: string[] }[] = [
  { id: "face", label: "Face", sections: ["faces"] },
  { id: "country", label: "Country", sections: ["country"] },
  { id: "food", label: "Food", sections: ["food"] },
  { id: "animal", label: "Animal", sections: ["animal"] },
  { id: "object", label: "Object", sections: ["object"] },
  { id: "brand", label: "Brand", sections: ["brand"] },
  { id: "car", label: "Car", sections: [] },
];
export const topicLabel = (t: Topic) => TOPICS.find((x) => x.id === t)?.label ?? t;

/**
 * Guess the Country plays in the Daily only through its flag or its map.
 * Landmark photos looked fine on paper but too many were moody scenery (a
 * mosque in silhouette at sunset) that only experts could place.
 */
export const COUNTRY_KINDS = ["flag", "map"];

/** Folds a name or file name to plain lowercase words: "Mute_Swan Emsworth2.JPG" → " mute swan emsworth2 ". */
const fold = (s: string) =>
  ` ${s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/** The Commons file a photo came from, from its credit link ("…/wiki/File:Mute_Swan_Emsworth2.JPG"). */
export function commonsFile(source: unknown): string {
  if (typeof source !== "string") return "";
  const at = source.indexOf("/File:");
  if (at < 0) return "";
  const raw = source.slice(at + 6);
  let name = raw;
  try {
    name = decodeURIComponent(raw);
  } catch {}
  return name.replace(/_/g, " ").replace(/\.[a-z0-9]+$/i, "");
}

/** Whether a file name names the answer (or one of its other names) as whole words. */
export function fileNames(file: string, names: string[]): boolean {
  const f = fold(file);
  return names.some((n) => {
    const w = fold(n.replace(/\s*\(.*?\)\s*/g, " "));
    return w.trim().length >= 3 && f.includes(w);
  });
}

/**
 * Whether a picture is clear enough to stand alone in the Daily, where it is
 * shown once, whole, with no zoom or ladder to help. Free play keeps every
 * picture; the Daily is stricter:
 *
 * - Animal, Object, Food: the photo's own file name must name the answer.
 *   Photos found only through a category or a "depicts" tag are often wide
 *   scenes with the subject tiny or missing (a bridge over a river, "Mute
 *   swan"); a file named after the animal nearly always shows it.
 * - Brand: the logo, never a product photo. Product photos include trade
 *   shows, shops and offices with the name on a sign.
 * - Country: the flag or the map (see COUNTRY_KINDS).
 */
export function dailyFit(topic: Topic, pic: { kind: string; file: string; names: string[] }): boolean {
  switch (topic) {
    case "animal":
      return pic.kind === "adult" && fileNames(pic.file, pic.names);
    case "object":
    case "food":
      return fileNames(pic.file, pic.names);
    case "brand":
      return pic.kind === "logo";
    case "country":
      return COUNTRY_KINDS.includes(pic.kind);
    default:
      return true;
  }
}

/** A picture as the browser gets it while playing: no name, only the answer's shape. `logo`: shown whole on white. */
export type DailyPicture = { slot: number; topic: Topic; label: string; image: string; shape: string; logo?: true };

/** A picture the Daily can use. `rating` is its learned difficulty (higher is harder). */
export type Candidate = { id: string; answerId: string; level: PictureLevel; reach: Reach; rating: number };
export type Picked<T extends Candidate = Candidate> = T & { topic: Topic };

/** FNV-1a hash of a string, for seeds. */
function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/* ---------- Themed days ---------- */

/**
 * A themed day swaps the famous face for one from a niche (Football Friday:
 * a footballer). Not switched on yet: THEMED_DAYS is empty until the first
 * theme is approved. `face` limits the face slot to pictures it accepts.
 */
export type DailyTheme<T extends Candidate = Candidate> = { name: string; face: (x: T) => boolean };

/** Themes by weekday (0 = Sunday … 5 = Friday). Example for later: `5: { name: "Football Friday", face: (x) => x.sport === "Football" }`. */
export const THEMED_DAYS: Partial<Record<number, DailyTheme>> = {};

/** Weekday of a Daily number. Daily #1 (24 November 2026) is a Tuesday. */
export const weekdayOf = (day: number) => (((day - 1 + 2) % 7) + 7) % 7;

export const themeFor = (day: number): DailyTheme | null => THEMED_DAYS[weekdayOf(day)] ?? null;

/* ---------- Picking the six ---------- */

const RANK: Record<PictureLevel, number> = { easy: 0, medium: 1, hard: 2 };

/**
 * Today's six, ordered easy to hard: one famous face (Easy), four pictures
 * from four other topics, and a wildcard from any topic. Only Global
 * pictures play, and exactly one of the six is Hard (the hardest picture
 * of that topic's Medium ones stands in when a topic has no Global Hard).
 *
 * Within a topic and level the pictures play in a fixed shuffled order, one
 * step a day, so a picture doesn't come back until its whole list has
 * played. No topic but Face gives more than one picture: topics with no
 * pictures yet sit out and faces fill their slots.
 */
export function pickDaily<T extends Candidate>(pools: Partial<Record<Topic, T[]>>, day: number, theme: DailyTheme<T> | null = null): Picked<T>[] {
  const rand = mulberry32(hash(`pixiq:daily:${day}`));
  const global = (t: Topic) => (pools[t] ?? []).filter((x) => x.reach === "global").sort((a, b) => a.id.localeCompare(b.id));
  const byTopic = new Map(TOPICS.map((t) => [t.id, global(t.id)] as const));
  const taken = new Set<string>();

  /** The day's picture from a topic at one of `levels`, skipping answers already in today's six. */
  const draw = (topic: Topic, levels: PictureLevel[], salt: string, keep: (x: T) => boolean = () => true): Picked<T> | null => {
    const pool = (byTopic.get(topic) ?? []).filter((x) => levels.includes(x.level) && keep(x) && !taken.has(x.answerId));
    if (!pool.length) return null;
    const order = shuffledOrder(pool.length, hash(`pixiq:${topic}:${levels.join("+")}:${salt}`));
    const x = pool[order[(day - 1) % pool.length]];
    taken.add(x.answerId);
    return { ...x, topic };
  };
  /** A level, else the nearest easier ones, else anything Global from the topic. */
  const drawNear = (topic: Topic, level: PictureLevel, salt: string, keep?: (x: T) => boolean) => {
    if (level === "hard") {
      const hard = draw(topic, ["hard"], salt, keep);
      if (hard) return hard;
      // No Global Hard here: the topic's hardest Medium.
      const mediums = (byTopic.get(topic) ?? []).filter((x) => x.level === "medium" && !taken.has(x.answerId) && (keep?.(x) ?? true));
      const top = mediums.sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id))[0];
      if (top) {
        taken.add(top.answerId);
        return { ...top, topic, level: "hard" as const };
      }
    }
    return draw(topic, [level], salt, keep) ?? draw(topic, ["easy", "medium"], salt, keep) ?? draw(topic, ["easy", "medium", "hard"], salt, keep);
  };

  const has = (t: Topic) => (byTopic.get(t)?.length ?? 0) > 0;
  const others = TOPICS.map((t) => t.id).filter((t) => t !== "face" && has(t));
  // The four other topics, one picture each, shuffled for the day. Topics
  // with no pictures yet leave their slot to another face, never to a
  // second picture from a topic already in today's six.
  const shuffled = shuffledOrder(others.length, hash(`pixiq:topics:${day}`)).map((i) => others[i]);
  const fill: Topic[] = Array.from({ length: 4 }, (_, i) => shuffled[i] ?? "face");
  // The wildcard: a topic not used yet, or a second face.
  const unused = shuffled.slice(4);
  const wildcardFrom: Topic[] = [...(has("face") ? ["face" as Topic] : []), ...unused];
  const wildcard: Topic = wildcardFrom.length ? wildcardFrom[Math.floor(rand() * wildcardFrom.length)] : "face";

  // Levels for the five slots after the face: one Easy, three Medium, one Hard, in a random order.
  const levels: PictureLevel[] = ["easy", "medium", "medium", "medium", "hard"];
  for (let i = levels.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [levels[i], levels[j]] = [levels[j], levels[i]];
  }

  const out: Picked<T>[] = [];
  const face = drawNear("face", "easy", theme ? `theme:${theme.name}` : "face", theme?.face);
  if (face) out.push({ ...face, level: face.level === "hard" ? "medium" : face.level });
  [...fill, wildcard].forEach((topic, i) => {
    const level = levels[i];
    let x = drawNear(topic, level, `slot${i}`);
    // A topic that ran dry: another face, else (only in a tiny library) any topic with something left.
    for (const t of ["face" as Topic, ...others]) x ??= drawNear(t, level, `slot${i}`);
    if (x) out.push(level === "hard" ? { ...x, level: "hard" } : x.level === "hard" ? { ...x, level: "medium" } : x);
  });
  // Easy to hard; within a level, by learned difficulty.
  return out.sort((a, b) => RANK[a.level] - RANK[b.level] || a.rating - b.rating || a.id.localeCompare(b.id)).slice(0, DAILY.pictures);
}

/* ---------- Letter blanks and letter feedback ---------- */

/** A name without a disambiguation in brackets: "Son Heung-min (footballer)" → "Son Heung-min". */
export const plainName = (name: string) => name.replace(/\s*\(.*?\)\s*/g, " ").trim();

const SLOT = /[\p{L}\p{N}]/u;
const strip = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "");

/**
 * The answer's shape for the letter blanks: "_" for each letter or digit,
 * spaces between words, other marks as they are. "Son Heung-min" →
 * "___ _____-___". Blanks count the same letters the feedback does.
 */
export function answerShape(name: string): string {
  return [...strip(plainName(name))].map((ch) => (SLOT.test(ch) ? "_" : /\s/.test(ch) ? " " : ch)).join("").replace(/\s+/g, " ");
}

export type LetterState = "right" | "close" | "absent";
/** One typed letter, coloured. */
export type Tile = { ch: string; state: LetterState };
/** A wrong try's feedback: the typed letters coloured word by word, and the blanks it fills (letter by its position among the answer's letters). */
export type Feedback = { tiles: Tile[][]; known: Record<number, string> };

/** Wordle scoring of one typed word against one answer word: right place, elsewhere in the word, or not in it. */
function score(guess: string, answer: string): LetterState[] {
  const g = [...guess];
  const a = [...answer];
  const out: LetterState[] = g.map(() => "absent");
  const left = new Map<string, number>();
  a.forEach((ch, i) => {
    if (g[i] === ch) out[i] = "right";
    else left.set(ch, (left.get(ch) ?? 0) + 1);
  });
  g.forEach((ch, i) => {
    if (out[i] === "right") return;
    const n = left.get(ch) ?? 0;
    if (n > 0) {
      out[i] = "close";
      left.set(ch, n - 1);
    }
  });
  return out;
}

const worth = (s: LetterState[]) => s.reduce((t, x) => t + (x === "right" ? 2 : x === "close" ? 1 : 0), 0);

/**
 * Letter feedback for a wrong try. Typed words line up with the answer's:
 * word for word when the counts match; a single typed word against the
 * answer word it fits best (a surname); otherwise all the letters run
 * together. Letters in the right place also fill the blanks.
 */
export function letterFeedback(typed: string, name: string): Feedback {
  const g = words(typed);
  const a = words(plainName(name));
  const starts: number[] = [];
  a.reduce((at, w) => (starts.push(at), at + [...w].length), 0);
  const known: Record<number, string> = {};
  const mark = (guess: string, answer: string, offset: number): Tile[] => {
    const s = score(guess, answer);
    s.forEach((st, i) => {
      if (st === "right") known[offset + i] = [...answer][i];
    });
    return [...guess].map((ch, i) => ({ ch, state: s[i] }));
  };
  if (!g.length || !a.length) return { tiles: [], known };
  if (g.length === a.length) return { tiles: g.map((w, i) => mark(w, a[i], starts[i])), known };
  if (g.length === 1) {
    let best = 0;
    a.forEach((w, i) => {
      const better = worth(score(g[0], w)) - worth(score(g[0], a[best]));
      if (better > 0 || (better === 0 && Math.abs([...w].length - [...g[0]].length) < Math.abs([...a[best]].length - [...g[0]].length))) best = i;
    });
    return { tiles: [mark(g[0], a[best], starts[best])], known };
  }
  // Different word counts: compare all the letters run together, then split back into the typed words.
  const flat = mark(g.join(""), a.join(""), 0);
  const tiles: Tile[][] = [];
  let at = 0;
  for (const w of g) {
    const n = [...w].length;
    tiles.push(flat.slice(at, at + n));
    at += n;
  }
  return { tiles, known };
}

/** Normalized letters of a name, the ones the blanks stand for. */
export const answerLetters = (name: string) => words(plainName(name)).join("");

/* ---------- Results ---------- */

/** How one picture went: named on the first try, on a later try, or missed. */
export type Outcome = "first" | "later" | "miss";

/** The focus rating for a score out of six, sharpest first. */
export const RATINGS: { min: number; label: string; line: string }[] = [
  { min: 6, label: "Pin sharp", line: "Every picture in focus." },
  { min: 5, label: "Sharp", line: "One slipped out of frame." },
  { min: 4, label: "Soft focus", line: "Mostly there. A little fuzzy round the edges." },
  { min: 2, label: "Blurry", line: "Squint and try again tomorrow." },
  { min: 0, label: "Lens cap on", line: "Happens to every photographer. New pictures tomorrow." },
];
export const ratingFor = (right: number) => RATINGS.find((r) => right >= r.min) ?? RATINGS[RATINGS.length - 1];

/** "0:48" */
export const clock = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const SQUARE: Record<Outcome, string> = { first: "🟩", later: "🟨", miss: "⬜" };

/** The share text: "Pixiq #12 · Pin sharp · 0:48", the six squares in the grid's two rows of three, and the link. */
export function shareText(day: number, outcomes: Outcome[], seconds: number, link: string) {
  const right = outcomes.filter((o) => o !== "miss").length;
  const squares = outcomes.map((o) => SQUARE[o]);
  const rows = [squares.slice(0, 3).join(""), squares.slice(3, 6).join("")].filter(Boolean);
  return `Pixiq #${day} · ${ratingFor(right).label} · ${clock(seconds)}\n${rows.join("\n")}\n${link}`;
}
