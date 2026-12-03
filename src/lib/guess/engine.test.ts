import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { clearReports, clueReviews, countByFacet, getClue, namesIn, nicheRatings, openDb, queryClues, recordPlay, reportClue, setQuality, upsertAnswer, upsertClue, type Db } from "./db.ts";
import { facetCounts, matchesFilter } from "./filters.ts";
import { homeFromTimeZone, levelByFame, shiftLevel, withHome, withOverride } from "./levels.ts";
import { pointsFor } from "./scoring.ts";
import { contextualRating, famePercentiles, NICHE_FULL_PLAYS, NICHE_MIN_PLAYS, playScore, priorRating, successChance, updateRating } from "./rating.ts";

describe("points", () => {
  it("halve for a hint and for an answer picked from four names", () => {
    const fast = { correct: true, seconds: 1, hint: false, guesses: 1 };
    const full = pointsFor(fast);
    assert.ok(full > 0);
    assert.equal(pointsFor({ ...fast, hint: true }), Math.round(full / 2));
    assert.equal(pointsFor({ ...fast, picked: true }), Math.round(full / 2));
    assert.equal(pointsFor({ ...fast, correct: false, picked: true }), 0);
  });
});

describe("ratings", () => {
  it("start the best-known answers easiest", () => {
    assert.ok(priorRating(1) < priorRating(0.5));
    assert.equal(priorRating(0.5), 1500);
    assert.ok(priorRating(0) > 1500);
    assert.deepEqual(famePercentiles([10, 30, 20]), [0, 1, 0.5]);
  });

  it("score fast answers higher, misses zero, hints half", () => {
    assert.equal(playScore({ correct: false, seconds: 1, hint: false }), 0);
    assert.equal(playScore({ correct: true, seconds: 0, hint: false }), 1);
    assert.equal(playScore({ correct: true, seconds: 15, hint: false }), 0.5);
    assert.equal(playScore({ correct: true, seconds: 0, hint: true }), 0.5);
  });

  it("learn: a clue everyone misses climbs, one everyone gets drops, then settles", () => {
    let hard = 1500;
    let easy = 1500;
    for (let n = 0; n < 40; n++) {
      hard = updateRating(hard, n, 0);
      easy = updateRating(easy, n, 1);
    }
    assert.ok(hard > 1700 && easy < 1300, `${hard} ${easy}`);
    // A clue players get about as often as its rating predicts barely moves.
    const r = 1600;
    assert.ok(Math.abs(updateRating(r, 200, successChance(r)) - r) < 1e-9);
  });
});

describe("picture levels and region tags", () => {
  it("set a level from fame and shift it within Easy to Hard", () => {
    assert.equal(levelByFame(120, { easy: 100, medium: 50 }), "easy");
    assert.equal(levelByFame(50, { easy: 100, medium: 50 }), "medium");
    assert.equal(levelByFame(49, { easy: 100, medium: 50 }), "hard");
    assert.equal(shiftLevel("easy", 2), "hard");
    assert.equal(shiftLevel("hard", 1), "hard");
    assert.equal(shiftLevel("medium", -5), "easy");
  });

  it("let a hand check win, ignoring anything that isn't a level or region", () => {
    const auto = { level: "medium", reach: "global" } as const;
    assert.deepEqual(withOverride(auto, { level: "easy" }), { level: "easy", reach: "global" });
    assert.deepEqual(withOverride(auto, { reach: "asia", checked: true }), { level: "medium", reach: "asia" });
    assert.deepEqual(withOverride(auto, { level: "nope" as never }), auto);
    assert.deepEqual(withOverride(auto, undefined), auto);
  });

  it("find the player's home region from their time zone", () => {
    assert.equal(homeFromTimeZone("Europe/London"), "europe");
    assert.equal(homeFromTimeZone("Asia/Seoul"), "asia");
    assert.equal(homeFromTimeZone("America/Sao_Paulo"), "americas");
    assert.equal(homeFromTimeZone("Australia/Sydney"), "oceania");
    assert.equal(homeFromTimeZone("Pacific/Honolulu"), "americas");
    assert.equal(homeFromTimeZone("Africa/Lagos"), "africa");
    assert.equal(homeFromTimeZone("UTC"), null);
    assert.equal(homeFromTimeZone(undefined), null);
    assert.equal(withHome("sport=Football", "Asia/Tokyo"), "sport=Football&home=asia");
    assert.equal(withHome("", "Europe/Paris"), "home=europe");
    assert.equal(withHome("", "UTC"), "");
  });
});

describe("facet filters", () => {
  const messi = { sport: ["Football"], team: ["Barcelona", "Argentina"], country: ["ar"] };
  it("ORs values within a facet and ANDs facets", () => {
    assert.ok(matchesFilter(messi, { sport: ["Football", "Basketball"] }));
    assert.ok(matchesFilter(messi, { sport: ["Football"], team: ["Argentina"] }));
    assert.ok(!matchesFilter(messi, { sport: ["Football"], country: ["kr"] }));
    assert.ok(matchesFilter(messi, { sport: [] }), "an empty choice doesn't filter");
  });

  it("counts each choice holding the other filters", () => {
    const items = [
      { answerId: "a", facets: { sport: ["Football"], country: ["kr"] } },
      { answerId: "b", facets: { sport: ["Football"], country: ["gb"] } },
      { answerId: "c", facets: { sport: ["Tennis"], country: ["kr"] } },
    ];
    assert.deepEqual(facetCounts(items, { sport: ["Football"], country: ["kr"] }, "sport"), { Football: 1, Tennis: 1 });
  });
});

function seed(): Db {
  const db = openDb(":memory:");
  const people = [
    { id: "son", name: "Son Heung-min", sport: "Football", country: "kr", fame: 76 },
    { id: "salah", name: "Mohamed Salah", sport: "Football", country: "eg", fame: 90 },
    { id: "faker", name: "Faker", sport: "Esports", country: "kr", fame: 40 },
  ];
  for (const p of people) {
    upsertAnswer(db, { id: p.id, section: "people", name: p.name, aliases: [], fame: p.fame, facets: { sport: [p.sport], country: [p.country], category: ["athletes"] } });
    upsertClue(db, { id: `${p.id}-1`, answerId: p.id, media: `faces/${p.id}.webp`, credit: { artist: "x" }, prior: 1500 });
  }
  return db;
}

describe("library database", () => {
  it("only serves clues that passed checks or were approved", () => {
    const db = seed();
    assert.equal(queryClues(db, "people").length, 0, "new clues wait for checks");
    setQuality(db, "son-1", { ok: true }, true);
    setQuality(db, "salah-1", { ok: false }, false);
    upsertClue(db, { id: "faker-1", answerId: "faker", media: "faces/faker.webp", credit: {}, prior: 1500, reviewed: "approved" });
    assert.deepEqual(queryClues(db, "people").map((c) => c.clueId), ["faker-1", "son-1"]);
  });

  it("lets the checks decide again when a person's decision is withdrawn", () => {
    const db = seed();
    setQuality(db, "son-1", { passed: false }, false);
    upsertClue(db, { id: "son-1", answerId: "son", media: "faces/son.webp", credit: {}, prior: 1500, reviewed: "approved" });
    assert.equal(queryClues(db, "people").length, 1, "approved by a person");
    upsertClue(db, { id: "son-1", answerId: "son", media: "faces/son.webp", credit: {}, prior: 1500, reviewed: null });
    assert.equal(queryClues(db, "people").length, 0, "back to the failed check");
  });

  it("never lets the automatic checks override a person", () => {
    const db = seed();
    upsertClue(db, { id: "son-1", answerId: "son", media: "faces/son.webp", credit: {}, prior: 1500, reviewed: "rejected" });
    setQuality(db, "son-1", {}, true);
    assert.equal(getClue(db, "son-1") && queryClues(db, "people").length, 0);
  });

  it("filters by facets in SQL and counts choices", () => {
    const db = seed();
    for (const id of ["son-1", "salah-1", "faker-1"]) setQuality(db, id, {}, true);
    assert.deepEqual(queryClues(db, "people", { sport: ["Football"], country: ["kr"] }).map((c) => c.name), ["Son Heung-min"]);
    assert.deepEqual(queryClues(db, "people", { country: ["kr"] }).map((c) => c.answerId).sort(), ["faker", "son"]);
    assert.deepEqual(countByFacet(db, "people", { country: ["kr"], sport: ["Football"] }, "sport"), { Esports: 1, Football: 1 });
    assert.deepEqual(queryClues(db, "people", { country: ["kr"] })[0].facets.category, ["athletes"]);
    assert.equal(namesIn(db, "people").length, 3);
  });

  it("learns ratings from plays and pulls reported photos", () => {
    const db = seed();
    setQuality(db, "son-1", { passed: true }, true);
    for (let i = 0; i < 5; i++) recordPlay(db, "son-1", { correct: false, seconds: 15, hint: false });
    assert.ok(getClue(db, "son-1")!.rating > 1500);
    assert.equal(getClue(db, "son-1")!.plays, 5);
    for (let i = 0; i < 3; i++) reportClue(db, "son-1");
    assert.equal(queryClues(db, "people").length, 0);
    clearReports(db, "son-1");
    assert.equal(queryClues(db, "people").length, 1, "a person kept it: back in play");
    assert.equal(clueReviews(db, "people").get("son-1")!.reports, 0);
  });
});

describe("niche ratings", () => {
  it("use the overall rating until a niche has enough plays, then blend into the niche's own", () => {
    assert.equal(contextualRating(1500), 1500);
    assert.equal(contextualRating(1500, { rating: 1900, plays: NICHE_MIN_PLAYS - 1 }), 1500);
    const some = contextualRating(1500, { rating: 1900, plays: NICHE_MIN_PLAYS });
    assert.ok(some > 1500 && some < 1900);
    assert.equal(contextualRating(1500, { rating: 1900, plays: NICHE_FULL_PLAYS }), 1900);
  });

  it("learn from that niche's plays only, starting from the overall rating", () => {
    const db = seed();
    setQuality(db, "son-1", {}, true);
    for (let i = 0; i < 6; i++) recordPlay(db, "son-1", { correct: true, seconds: 1, hint: false }, 15, "athlete");
    for (let i = 0; i < 6; i++) recordPlay(db, "son-1", { correct: false, seconds: 15, hint: false }, 15, "athlete?region=korea");
    const everyone = nicheRatings(db, "athlete").get("son-1")!;
    const korea = nicheRatings(db, "athlete?region=korea").get("son-1")!;
    assert.equal(everyone.plays, 6);
    assert.ok(everyone.rating < 1500, "easy for the section's players");
    assert.ok(korea.rating > everyone.rating, "missed by players of the Korea mix");
    assert.equal(getClue(db, "son-1")!.plays, 12, "every play also counts overall");
    recordPlay(db, "son-1", { correct: true, seconds: 1, hint: false });
    assert.equal(nicheRatings(db, "").size, 0, "no niche, no niche rating");
  });

  it("add the niche column to databases made before it existed", () => {
    const path = join(mkdtempSync(join(tmpdir(), "guess-")), "old.db");
    const old = new DatabaseSync(path);
    old.exec("CREATE TABLE plays (clue_id TEXT NOT NULL, at INTEGER NOT NULL, correct INTEGER NOT NULL, seconds REAL NOT NULL, hint INTEGER NOT NULL)");
    old.close();
    const db = openDb(path);
    const cols = (db.prepare("PRAGMA table_info(plays)").all() as { name: string }[]).map((c) => c.name);
    assert.ok(cols.includes("niche"));
    db.close();
  });
});

describe("automatic photo checks", () => {
  const good = { width: 480, height: 600, brightness: 110, contrast: 60, sharpness: 400 };
  it("passes a decent photo and names what's wrong with a bad one", async () => {
    const { checkPhoto, PHOTO_RULES } = await import("./quality.ts");
    assert.deepEqual(checkPhoto(good, PHOTO_RULES), { passed: true, failures: [], pending: [] });
    const bad = checkPhoto({ ...good, width: 120, height: 150, sharpness: 5 }, PHOTO_RULES);
    assert.ok(!bad.passed);
    assert.equal(bad.failures.length, 2);
  });

  it("keeps people photos waiting until the face check has run, then judges the face", async () => {
    const { checkPhoto, PEOPLE_RULES } = await import("./quality.ts");
    assert.deepEqual(checkPhoto(good, PEOPLE_RULES).pending, ["face check not run"]);
    const face = { count: 1, score: 0.97, area: 0.12, size: 0.4, inFrame: true, landmarks: 1 };
    assert.ok(checkPhoto({ ...good, face }, PEOPLE_RULES).passed);
    assert.ok(!checkPhoto({ ...good, face: { ...face, count: 3 } }, PEOPLE_RULES).passed, "group shot");
    assert.ok(!checkPhoto({ ...good, face: { ...face, landmarks: 0.6 } }, PEOPLE_RULES).passed, "covered face");
    assert.ok(!checkPhoto({ ...good, face: { ...face, inFrame: false } }, PEOPLE_RULES).passed, "cut off");
    assert.ok(!checkPhoto({ ...good, face: { ...face, count: 0 } }, PEOPLE_RULES).passed, "no face");
    assert.ok(!checkPhoto({ ...good, face: { ...face, size: 0.15 } }, PEOPLE_RULES).passed, "face too small");
  });
});
