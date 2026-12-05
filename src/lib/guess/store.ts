/*
 * What the Guess engine learns from play: each clue's difficulty rating,
 * its play count and player reports, every clue's rating inside each niche,
 * and a log of plays so ratings can be recomputed.
 *
 * The library itself (answers, photos, filters) never changes while the site
 * runs, so it ships with the build (see library.ts). Only this part is
 * written to while people play. Locally it lives in data/guess.db next to
 * the library tables; on Cloudflare it lives in D1 (migrations/), with the
 * same tables and SQL. Both are reached through `Sql`, so the rules here are
 * written once.
 */

import { playScore, updateRating } from "./rating.ts";

export type Value = string | number | null;
export type Statement = { sql: string; params: Value[] };

/** The few things the store needs from a database: read rows, and write several statements together. */
export interface Sql {
  all<T>(sql: string, params?: Value[]): Promise<T[]>;
  batch(statements: Statement[]): Promise<void>;
}

/** Reports from players that take a clue out of play until someone looks at it. */
export const REPORT_LIMIT = 3;

/** The store's tables. The same text is the first D1 migration (migrations/0001_learning.sql). */
export const STORE_SCHEMA = `
CREATE TABLE IF NOT EXISTS clue_stats (
  clue_id TEXT PRIMARY KEY,
  section TEXT NOT NULL,
  rating REAL NOT NULL,
  plays INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  reports INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS clue_stats_section ON clue_stats(section);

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
`;

export type ClueStats = { rating: number; plays: number; correct: number; reports: number };
export type NicheStats = { rating: number; plays: number };

/** What has been learned about a section's clues, keyed by clue id. Clues nobody has played or reported have no row. */
export async function sectionStats(sql: Sql, section: string): Promise<Map<string, ClueStats>> {
  const rows = await sql.all<ClueStats & { clue_id: string }>("SELECT clue_id, rating, plays, correct, reports FROM clue_stats WHERE section = ?", [section]);
  return new Map(rows.map(({ clue_id, ...s }) => [clue_id, s]));
}

/** Every clue's rating inside one niche, keyed by clue id. */
export async function nicheRatings(sql: Sql, niche: string): Promise<Map<string, NicheStats>> {
  const rows = await sql.all<NicheStats & { clue_id: string }>("SELECT clue_id, rating, plays FROM niche_ratings WHERE niche = ?", [niche]);
  return new Map(rows.map(({ clue_id, ...s }) => [clue_id, s]));
}

const marks = (n: number) => Array.from({ length: n }, () => "?").join(", ");

export type Play = { correct: boolean; seconds: number; hint: boolean };
/** One answered clue: `prior` is its starting rating from the library, used until it has a row of its own. */
export type PlayEntry = { clueId: string; section: string; prior: number; play: Play; clock: number };

/**
 * Logs plays and moves each clue's rating towards how hard players found
 * it: the overall rating, and the rating inside the niche the round was
 * played in. A niche rating starts from the overall rating and then learns
 * from that niche's plays only. A ladder's photos are recorded together.
 */
export async function recordPlays(sql: Sql, entries: PlayEntry[], niche = "", now = Date.now()) {
  if (!entries.length) return;
  const ids = entries.map((e) => e.clueId);
  const [stats, local] = await Promise.all([
    sql.all<{ clue_id: string; rating: number; plays: number }>(`SELECT clue_id, rating, plays FROM clue_stats WHERE clue_id IN (${marks(ids.length)})`, ids),
    niche
      ? sql.all<{ clue_id: string; rating: number; plays: number }>(`SELECT clue_id, rating, plays FROM niche_ratings WHERE niche = ? AND clue_id IN (${marks(ids.length)})`, [niche, ...ids])
      : Promise.resolve([]),
  ]);
  const overall = new Map(stats.map((r) => [r.clue_id, r]));
  const inNiche = new Map(local.map((r) => [r.clue_id, r]));
  const out: Statement[] = [];
  for (const e of entries) {
    const seconds = Math.min(e.clock, Math.max(0, Number(e.play.seconds) || 0));
    const score = playScore({ ...e.play, seconds }, e.clock);
    const c = overall.get(e.clueId) ?? { rating: e.prior, plays: 0 };
    out.push({
      sql: `INSERT INTO clue_stats (clue_id, section, rating, plays, correct) VALUES (?, ?, ?, 1, ?)
            ON CONFLICT(clue_id) DO UPDATE SET rating = excluded.rating, plays = clue_stats.plays + 1, correct = clue_stats.correct + excluded.correct`,
      params: [e.clueId, e.section, updateRating(c.rating, c.plays, score), e.play.correct ? 1 : 0],
    });
    out.push({
      sql: "INSERT INTO plays (clue_id, at, correct, seconds, hint, niche) VALUES (?, ?, ?, ?, ?, ?)",
      params: [e.clueId, now, e.play.correct ? 1 : 0, seconds, e.play.hint ? 1 : 0, niche],
    });
    if (!niche) continue;
    const n = inNiche.get(e.clueId) ?? { rating: c.rating, plays: 0 };
    out.push({
      sql: `INSERT INTO niche_ratings (clue_id, niche, rating, plays) VALUES (?, ?, ?, 1)
            ON CONFLICT(niche, clue_id) DO UPDATE SET rating = excluded.rating, plays = niche_ratings.plays + 1`,
      params: [e.clueId, niche, updateRating(n.rating, n.plays, score)],
    });
  }
  await sql.batch(out);
}

/** A player flagged a photo (wrong person, bad crop…). REPORT_LIMIT reports take it out of play. */
export async function reportClue(sql: Sql, clueId: string, section: string, prior: number) {
  await sql.batch([
    {
      sql: `INSERT INTO clue_stats (clue_id, section, rating, reports) VALUES (?, ?, ?, 1)
            ON CONFLICT(clue_id) DO UPDATE SET reports = clue_stats.reports + 1`,
      params: [clueId, section, prior],
    },
  ]);
}

/** A person looked at a reported photo and kept it: the reports are cleared. */
export async function clearReports(sql: Sql, clueId: string) {
  await sql.batch([{ sql: "UPDATE clue_stats SET reports = 0 WHERE clue_id = ?", params: [clueId] }]);
}

/** Whether players' reports keep a clue out of play. */
export const isReported = (s: Pick<ClueStats, "reports"> | undefined) => (s?.reports ?? 0) >= REPORT_LIMIT;

/* ---------- Databases ---------- */

/** The parts of Cloudflare D1 the store uses. */
export type D1Like = {
  prepare(query: string): { bind(...values: Value[]): D1Bound };
  batch(statements: D1Bound[]): Promise<unknown>;
};
type D1Bound = { all<T>(): Promise<{ results: T[] }> };

/** The store on Cloudflare D1. */
export const d1Sql = (d1: D1Like): Sql => ({
  all: async <T>(sql: string, params: Value[] = []) => (await d1.prepare(sql).bind(...params).all<T>()).results,
  batch: async (statements) => {
    if (statements.length) await d1.batch(statements.map((s) => d1.prepare(s.sql).bind(...s.params)));
  },
});

/** The parts of node:sqlite's DatabaseSync the store uses. */
export type SyncDbLike = {
  prepare(sql: string): { all(...params: Value[]): unknown[]; run(...params: Value[]): unknown };
  exec(sql: string): void;
};

/** The store on a local SQLite database (data/guess.db while developing, or one in memory for tests). */
export const sqliteSql = (db: SyncDbLike): Sql => ({
  all: async <T>(sql: string, params: Value[] = []) => db.prepare(sql).all(...params) as T[],
  batch: async (statements) => {
    db.exec("BEGIN");
    try {
      for (const s of statements) db.prepare(s.sql).run(...s.params);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  },
});
