/*
 * The Guess library database, shared by every Guess section.
 *
 *   answers  what players type ("Lionel Messi", "Japan", "VGA cable"), with
 *            accepted spellings and a fame score
 *   facets   filter tags per answer, several values allowed per facet
 *            (sport = Football; team = Barcelona, Inter Miami, Argentina)
 *   clues    the photos shown for an answer, each with its level (Easy,
 *            Medium, Hard) and region tag (see levels.ts), its own learned
 *            difficulty rating, automatic quality results and review status
 *   plays    one row per answered clue, so ratings can be recomputed, with
 *            the niche it was played in (the section and its filters)
 *   niche_ratings  a clue's rating inside one niche ("athlete?sport=Football"),
 *            learned from that niche's plays alone (see contextualRating)
 *
 * Runs on SQLite through Node's built-in driver. The same schema moves to a
 * hosted SQLite (Cloudflare D1 or Turso) when the site goes online.
 */

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Facets, FacetFilter } from "./filters.ts";
import { without } from "./filters.ts";
import { playScore, priorRating, updateRating } from "./rating.ts";
import type { PictureLevel, Reach } from "./levels.ts";

export type Db = DatabaseSync;

/** Clue statuses that can be played: passed the automatic checks, or approved by a person. */
export const PLAYABLE = ["approved", "auto_ok"] as const;
export type ClueStatus = "pending" | "auto_ok" | "auto_reject" | "approved" | "rejected" | "reported";
/** Reports from players that take a clue out of play until someone looks at it. */
export const REPORT_LIMIT = 3;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS answers (
  id TEXT PRIMARY KEY,
  section TEXT NOT NULL,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  fame REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS answers_section ON answers(section, status);

CREATE TABLE IF NOT EXISTS facets (
  answer_id TEXT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
  facet TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (answer_id, facet, value)
);
CREATE INDEX IF NOT EXISTS facets_lookup ON facets(facet, value, answer_id);

CREATE TABLE IF NOT EXISTS clues (
  id TEXT PRIMARY KEY,
  answer_id TEXT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'photo',
  media TEXT NOT NULL,
  credit TEXT NOT NULL DEFAULT '{}',
  width INTEGER,
  height INTEGER,
  quality TEXT NOT NULL DEFAULT '{}',
  focus TEXT,
  level TEXT NOT NULL DEFAULT 'medium',
  reach TEXT NOT NULL DEFAULT 'global',
  status TEXT NOT NULL DEFAULT 'pending',
  rating REAL NOT NULL,
  plays INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  reports INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS clues_answer ON clues(answer_id, status);

CREATE TABLE IF NOT EXISTS plays (
  clue_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  seconds REAL NOT NULL,
  hint INTEGER NOT NULL,
  niche TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS niche_ratings (
  clue_id TEXT NOT NULL,
  niche TEXT NOT NULL,
  rating REAL NOT NULL,
  plays INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (niche, clue_id)
);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export function openDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  db.exec(SCHEMA);
  // Databases made before niches existed: add the column to their plays.
  const cols = db.prepare("PRAGMA table_info(plays)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "niche")) db.exec("ALTER TABLE plays ADD COLUMN niche TEXT NOT NULL DEFAULT ''");
  // ...and before zoom reveals: add the focus point to their clues.
  const clueCols = db.prepare("PRAGMA table_info(clues)").all() as { name: string }[];
  if (!clueCols.some((c) => c.name === "focus")) db.exec("ALTER TABLE clues ADD COLUMN focus TEXT");
  // ...and before picture levels and region tags.
  if (!clueCols.some((c) => c.name === "level")) {
    db.exec("ALTER TABLE clues ADD COLUMN level TEXT NOT NULL DEFAULT 'medium'; ALTER TABLE clues ADD COLUMN reach TEXT NOT NULL DEFAULT 'global'");
    // Every section must sync again to fill them in.
    db.exec("DELETE FROM meta WHERE key LIKE '%:source'");
  }
  return db;
}

export const getMeta = (db: Db, key: string) => (db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined)?.value ?? null;
export const setMeta = (db: Db, key: string, value: string) =>
  db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);

/* ---------- Writing the library ---------- */

export type AnswerInput = { id: string; section: string; name: string; aliases: string[]; fame: number; facets: Facets; status?: "active" | "retired" };

export function upsertAnswer(db: Db, a: AnswerInput) {
  db.prepare(
    `INSERT INTO answers (id, section, name, aliases, fame, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET section = excluded.section, name = excluded.name, aliases = excluded.aliases,
       fame = excluded.fame, status = excluded.status, updated_at = excluded.updated_at`,
  ).run(a.id, a.section, a.name, JSON.stringify(a.aliases), a.fame, a.status ?? "active", Date.now());
  db.prepare("DELETE FROM facets WHERE answer_id = ?").run(a.id);
  const add = db.prepare("INSERT OR IGNORE INTO facets (answer_id, facet, value) VALUES (?, ?, ?)");
  for (const [facet, values] of Object.entries(a.facets)) for (const v of values) if (v) add.run(a.id, facet, v);
}

export type ClueInput = {
  id: string;
  answerId: string;
  media: string;
  credit: unknown;
  kind?: string;
  width?: number | null;
  height?: number | null;
  /** For a zoom reveal: where the zoom starts, [x, y] as fractions of the photo (see Focus in src/features/guess/logic.ts). */
  focus?: [number, number] | null;
  /** Easy, Medium or Hard, and where the picture is known (see levels.ts). Updated on every sync; Medium and Global if left out. */
  level?: PictureLevel;
  reach?: Reach;
  /** Starting rating for a new clue (see priorRating); ignored once the clue exists. */
  prior: number;
  /**
   * A person's decision, which overrides the automatic checks. null means
   * nobody decided: a past decision is cleared and the checks decide again.
   */
  reviewed?: "approved" | "rejected" | null;
};

export function upsertClue(db: Db, c: ClueInput) {
  db.prepare(
    `INSERT INTO clues (id, answer_id, kind, media, credit, width, height, focus, level, reach, status, rating) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET answer_id = excluded.answer_id, kind = excluded.kind, media = excluded.media,
       credit = excluded.credit, width = COALESCE(excluded.width, clues.width), height = COALESCE(excluded.height, clues.height),
       focus = excluded.focus, level = excluded.level, reach = excluded.reach`,
  ).run(
    c.id,
    c.answerId,
    c.kind ?? "photo",
    c.media,
    JSON.stringify(c.credit ?? {}),
    c.width ?? null,
    c.height ?? null,
    c.focus ? JSON.stringify(c.focus) : null,
    c.level ?? "medium",
    c.reach ?? "global",
    c.reviewed ?? "pending",
    c.prior,
  );
  if (c.reviewed) db.prepare("UPDATE clues SET status = ? WHERE id = ?").run(c.reviewed, c.id);
  else if (c.reviewed === null) {
    db.prepare(
      `UPDATE clues SET status = CASE json_extract(quality, '$.passed') WHEN 1 THEN 'auto_ok' WHEN 0 THEN 'auto_reject' ELSE 'pending' END
       WHERE id = ? AND status IN ('approved', 'rejected')`,
    ).run(c.id);
  }
}

/** Saves the automatic quality checks. Never overrides a person's decision. */
export function setQuality(db: Db, clueId: string, quality: unknown, passed: boolean) {
  db.prepare(
    `UPDATE clues SET quality = ?, status = CASE WHEN status IN ('approved', 'rejected', 'reported') THEN status ELSE ? END WHERE id = ?`,
  ).run(JSON.stringify(quality), passed ? "auto_ok" : "auto_reject", clueId);
}

/** Retires answers and clues of a section that are no longer in its source list. */
export function retireMissing(db: Db, section: string, keepAnswerIds: string[]) {
  const keep = new Set(keepAnswerIds);
  const ids = (db.prepare("SELECT id FROM answers WHERE section = ? AND status = 'active'").all(section) as { id: string }[]).map((r) => r.id);
  const retire = db.prepare("UPDATE answers SET status = 'retired' WHERE id = ?");
  for (const id of ids) if (!keep.has(id)) retire.run(id);
}

/* ---------- Reading ---------- */

export type ClueRow = {
  clueId: string;
  answerId: string;
  name: string;
  aliases: string[];
  fame: number;
  rating: number;
  plays: number;
  /** What the photo shows, where a section sorts its photos ("street", "flag"…); "photo" otherwise. */
  kind: string;
  /** Its automatic level and region tag; a hand check can override them (see src/features/guess/levels.ts). */
  level: PictureLevel;
  reach: Reach;
  media: string;
  credit: unknown;
  facets: Facets;
  /** For a zoom reveal: where the zoom starts, if the photo has a focus point. */
  focus?: [number, number];
};

type RawClue = Omit<ClueRow, "aliases" | "credit" | "facets" | "focus"> & { aliases: string; credit: string; focus: string | null };

const parseClue = ({ focus, ...r }: RawClue, facets: Facets): ClueRow => ({
  ...r,
  aliases: JSON.parse(r.aliases),
  credit: JSON.parse(r.credit),
  facets,
  ...(focus ? { focus: JSON.parse(focus) as [number, number] } : {}),
});

/** SQL conditions for a facet filter: one sub-query per facet, values OR'd within it. */
function filterSql(filter: FacetFilter): { sql: string; params: string[] } {
  const parts: string[] = [];
  const params: string[] = [];
  for (const [facet, values] of Object.entries(filter)) {
    if (!values.length) continue;
    parts.push(`a.id IN (SELECT answer_id FROM facets WHERE facet = ? AND value IN (${values.map(() => "?").join(", ")}))`);
    params.push(facet, ...values);
  }
  return { sql: parts.length ? ` AND ${parts.join(" AND ")}` : "", params };
}

const PLAYABLE_SQL = `a.status = 'active' AND c.status IN (${PLAYABLE.map((s) => `'${s}'`).join(", ")})`;

/** Playable clues in a section that match a filter, with their answers' facets. */
export function queryClues(db: Db, section: string, filter: FacetFilter = {}): ClueRow[] {
  const f = filterSql(filter);
  const rows = db
    .prepare(
      `SELECT c.id AS clueId, c.answer_id AS answerId, a.name, a.aliases, a.fame, c.rating, c.plays, c.kind, c.level, c.reach, c.media, c.credit, c.focus
       FROM clues c JOIN answers a ON a.id = c.answer_id
       WHERE a.section = ? AND ${PLAYABLE_SQL}${f.sql}
       ORDER BY c.id`,
    )
    .all(section, ...f.params) as RawClue[];
  const facets = facetsFor(db, [...new Set(rows.map((r) => r.answerId))]);
  return rows.map((r) => parseClue(r, facets.get(r.answerId) ?? {}));
}

function facetsFor(db: Db, answerIds: string[]): Map<string, Facets> {
  const out = new Map<string, Facets>();
  for (let i = 0; i < answerIds.length; i += 500) {
    const chunk = answerIds.slice(i, i + 500);
    const rows = db
      .prepare(`SELECT answer_id, facet, value FROM facets WHERE answer_id IN (${chunk.map(() => "?").join(", ")})`)
      .all(...chunk) as { answer_id: string; facet: string; value: string }[];
    for (const r of rows) {
      const f = out.get(r.answer_id) ?? {};
      (f[r.facet] ??= []).push(r.value);
      out.set(r.answer_id, f);
    }
  }
  return out;
}

/**
 * How many answers each value of a facet would give, holding the other
 * filters fixed, so the menu can show counts and grey out thin choices.
 */
export function countByFacet(db: Db, section: string, filter: FacetFilter, facet: string): Record<string, number> {
  const f = filterSql(without(filter, facet));
  const rows = db
    .prepare(
      `SELECT fv.value AS value, COUNT(DISTINCT a.id) AS n
       FROM answers a JOIN clues c ON c.answer_id = a.id JOIN facets fv ON fv.answer_id = a.id AND fv.facet = ?
       WHERE a.section = ? AND ${PLAYABLE_SQL}${f.sql}
       GROUP BY fv.value`,
    )
    .all(facet, section, ...f.params) as { value: string; n: number }[];
  return Object.fromEntries(rows.map((r) => [r.value, r.n]));
}

export function getClue(db: Db, clueId: string): ClueRow | null {
  const r = db
    .prepare(
      `SELECT c.id AS clueId, c.answer_id AS answerId, a.name, a.aliases, a.fame, c.rating, c.plays, c.kind, c.level, c.reach, c.media, c.credit, c.focus
       FROM clues c JOIN answers a ON a.id = c.answer_id WHERE c.id = ?`,
    )
    .get(clueId) as RawClue | undefined;
  if (!r) return null;
  return parseClue(r, facetsFor(db, [r.answerId]).get(r.answerId) ?? {});
}

/** Every active answer's names in a section, for spotting guesses closer to someone else. */
export function namesIn(db: Db, section: string): { id: string; name: string; aliases: string[] }[] {
  const rows = db.prepare("SELECT id, name, aliases FROM answers WHERE section = ? AND status = 'active'").all(section) as { id: string; name: string; aliases: string }[];
  return rows.map((r) => ({ id: r.id, name: r.name, aliases: JSON.parse(r.aliases) }));
}

/* ---------- Learning from play ---------- */

export type Play = { correct: boolean; seconds: number; hint: boolean };

/**
 * Logs a play and moves the clue's rating towards how hard players found it:
 * the overall rating, and the rating inside the niche the round was played
 * in. A niche rating starts from the overall rating and then learns from
 * that niche's plays only.
 */
export function recordPlay(db: Db, clueId: string, play: Play, clock = 15, niche = "") {
  const c = db.prepare("SELECT rating, plays FROM clues WHERE id = ?").get(clueId) as { rating: number; plays: number } | undefined;
  if (!c) return;
  const seconds = Math.min(clock, Math.max(0, Number(play.seconds) || 0));
  const score = playScore({ ...play, seconds }, clock);
  db.prepare("UPDATE clues SET rating = ?, plays = plays + 1, correct = correct + ? WHERE id = ?").run(updateRating(c.rating, c.plays, score), play.correct ? 1 : 0, clueId);
  db.prepare("INSERT INTO plays (clue_id, at, correct, seconds, hint, niche) VALUES (?, ?, ?, ?, ?, ?)").run(clueId, Date.now(), play.correct ? 1 : 0, seconds, play.hint ? 1 : 0, niche);
  if (!niche) return;
  const n = (db.prepare("SELECT rating, plays FROM niche_ratings WHERE niche = ? AND clue_id = ?").get(niche, clueId) as { rating: number; plays: number } | undefined) ?? {
    rating: c.rating,
    plays: 0,
  };
  db.prepare(
    `INSERT INTO niche_ratings (clue_id, niche, rating, plays) VALUES (?, ?, ?, 1)
     ON CONFLICT(niche, clue_id) DO UPDATE SET rating = excluded.rating, plays = niche_ratings.plays + 1`,
  ).run(clueId, niche, updateRating(n.rating, n.plays, score));
}

/** Every clue's rating inside one niche, keyed by clue id. */
export function nicheRatings(db: Db, niche: string): Map<string, { rating: number; plays: number }> {
  const rows = db.prepare("SELECT clue_id, rating, plays FROM niche_ratings WHERE niche = ?").all(niche) as { clue_id: string; rating: number; plays: number }[];
  return new Map(rows.map((r) => [r.clue_id, { rating: r.rating, plays: r.plays }]));
}

/** A player flagged a photo (wrong person, bad crop…). Enough reports take it out of play. */
export function reportClue(db: Db, clueId: string) {
  db.prepare(
    `UPDATE clues SET reports = reports + 1,
       status = CASE WHEN reports + 1 >= ? AND status IN ('auto_ok', 'approved', 'pending') THEN 'reported' ELSE status END
     WHERE id = ?`,
  ).run(REPORT_LIMIT, clueId);
}

/** A person looked at a reported photo and kept it: the reports are cleared. */
export function clearReports(db: Db, clueId: string) {
  db.prepare(
    `UPDATE clues SET reports = 0,
       status = CASE WHEN status = 'reported'
         THEN CASE json_extract(quality, '$.passed') WHEN 1 THEN 'auto_ok' WHEN 0 THEN 'auto_reject' ELSE 'pending' END
         ELSE status END
     WHERE id = ?`,
  ).run(clueId);
}

export type ClueReview = { id: string; status: ClueStatus; quality: { passed?: boolean; failures?: string[] }; reports: number; plays: number; rating: number };

/** Review details for every clue in a section, keyed by clue id. */
export function clueReviews(db: Db, section: string): Map<string, ClueReview> {
  const rows = db
    .prepare(
      `SELECT c.id, c.status, c.quality, c.reports, c.plays, c.rating FROM clues c JOIN answers a ON a.id = c.answer_id WHERE a.section = ?`,
    )
    .all(section) as (Omit<ClueReview, "quality"> & { quality: string })[];
  return new Map(rows.map((r) => [r.id, { ...r, quality: JSON.parse(r.quality) }]));
}

export { priorRating };
