-- What the Guess engine learns from play (see src/lib/guess/store.ts, STORE_SCHEMA).
-- Apply with `npm run cf:db`.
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
