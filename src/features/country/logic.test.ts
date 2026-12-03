import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mulberry32 } from "../../lib/daily.ts";
import { DatabaseSync } from "node:sqlite";
import { openDb, queryClues } from "../../lib/guess/db.ts";
import { judge } from "../../lib/guess/judge.ts";
import { MAX_SCORE, pointsFor, tierFor } from "../../lib/guess/scoring.ts";
import { buildLadder, clockFor, dailyRound, describe as describeChoice, ladderId, ladderPhotoIds, parseChallenge, parseChoice, poolFor, stepAt, type Item } from "../guess/logic.ts";
import { SETUPS, plural } from "../guess/setups.ts";
import { COUNTRIES, KNOWN } from "./countries.ts";
import { SECTION, answerIdFor, facetsOf, syncCountries, type CountryPhoto } from "./library.ts";
import { DAILY_COUNTRY_KINDS, EASY_COUNTRIES, countryPhotoTags } from "../guess/levels.ts";
import { ROOM, apply, newRoom } from "../guess/room/logic.ts";

const country = SETUPS.country;
const ladder = country.clue.ladder!;

describe("country list", () => {
  it("has every well-known country, 50 of them, with unique ids", () => {
    assert.equal(KNOWN.size, 50);
    assert.equal(COUNTRIES.filter((c) => c.known).length, 50);
    assert.equal(new Set(COUNTRIES.map((c) => c.id)).size, COUNTRIES.length);
    assert.ok(COUNTRIES.length >= 195);
  });

  it("accepts short forms and forgives typos, but not a neighbour's name", () => {
    const named = COUNTRIES.map((c) => ({ id: c.id, name: c.name, aliases: c.aliases }));
    const by = (id: string) => named.find((c) => c.id === id)!;
    assert.ok(judge("USA", by("US"), named).correct);
    assert.ok(judge("uk", by("GB"), named).correct);
    assert.ok(judge("Phillipines", by("PH"), named).correct);
    assert.ok(judge("Czech Republic", by("CZ"), named).correct);
    assert.equal(judge("Austria", by("AU"), named).correct, false);
    assert.equal(judge("Niger", by("NG"), named).correct, false);
    assert.equal(judge("Iran", by("IQ"), named).correct, false);
    assert.equal(judge("Korea", by("KP"), named).correct, false);
  });
});

/** Made-up photos: every kind for a well-known country, fewer for a small one. */
const photo = (country: string, kind: CountryPhoto["kind"], n: number): CountryPhoto => ({
  id: `${country.toLowerCase()}${kind.slice(0, 3)}${n}`.padEnd(10, "0").slice(0, 10),
  country,
  kind,
  image: `countries/${country}-${kind}-${n}.webp`,
  subject: `${kind} ${n}`,
  file: `${country}-${kind}-${n}.jpg`,
  credit: { artist: "A", license: "CC BY 4.0", licenseUrl: "", source: "" },
  width: 720,
  height: 480,
  checks: { passed: true, failures: [] },
  status: "unreviewed",
});

describe("photo ladders", () => {
  const full = (["street", "street", "nature", "food", "culture", "landmark", "landmark", "flag", "map"] as const).map((k, i) => ({ id: `p${i}`, answerId: "a", kind: k }));

  it("picks one photo per step, hardest first, ending on a flag or map", () => {
    for (let seed = 1; seed < 30; seed++) {
      const l = buildLadder(full, ladder, mulberry32(seed));
      assert.equal(l.length, 4);
      assert.ok(["street", "nature"].includes(l[0].kind));
      assert.ok(["food", "culture"].includes(l[1].kind));
      assert.equal(l[2].kind, "landmark");
      assert.ok(["flag", "map", "money"].includes(l[3].kind));
      assert.equal(new Set(l.map((p) => p.id)).size, 4);
    }
  });

  it("prefers photos not seen before", () => {
    const seen = new Set(["p0", "p5", "p7"]);
    for (let seed = 1; seed < 20; seed++) {
      const l = buildLadder(full, ladder, mulberry32(seed), seen);
      assert.ok(!l.some((p) => seen.has(p.id)), "an unseen photo was available for every step");
    }
  });

  it("borrows for a missing step and never spends the only flag early", () => {
    const thin = [
      { id: "s", answerId: "a", kind: "street" },
      { id: "l", answerId: "a", kind: "landmark" },
      { id: "l2", answerId: "a", kind: "landmark" },
      { id: "f", answerId: "a", kind: "flag" },
    ];
    const l = buildLadder(thin, ladder, mulberry32(3));
    assert.deepEqual(
      l.map((p) => p.kind),
      ["street", "landmark", "landmark", "flag"],
    );
  });

  it("round-trips ladder ids through challenge links", () => {
    const id = ladderId([{ id: "3f9a0c1b2d" }, { id: "aa11bb22cc" }, { id: "0123456789" }, { id: "fedcba9876" }]);
    assert.deepEqual(ladderPhotoIds(id), ["3f9a0c1b2d", "aa11bb22cc", "0123456789", "fedcba9876"]);
    const ch = parseChallenge(new URLSearchParams(`vs=${id}.${id.replace("3f", "4f")}`));
    assert.equal(ch?.ids.length, 2);
  });

  it("times the steps: a new photo every few seconds, scoring less on each", () => {
    assert.equal(clockFor(country), 24);
    assert.equal(clockFor(SETUPS.athlete), 15);
    assert.equal(stepAt(ladder, 0), 1);
    assert.equal(stepAt(ladder, 5.9), 1);
    assert.equal(stepAt(ladder, 6), 2);
    assert.equal(stepAt(ladder, 23.9), 4);
    assert.equal(stepAt(ladder, 40), 4);
    const pts = [1, 2, 3, 4].map((step) => pointsFor({ correct: true, seconds: 20, hint: false, guesses: 1, step }));
    assert.deepEqual(pts, [...pts].sort((a, b) => b - a));
    assert.equal(pts[0] * 10, MAX_SCORE);
    assert.equal(tierFor({ correct: false, seconds: 3, hint: false, guesses: 1, step: 1 }).id, "missed");
    // People sections still score on speed.
    assert.equal(tierFor({ correct: true, seconds: 1, hint: false, guesses: 1 }).id, "lightning");
  });
});

describe("country rooms", () => {
  it("give each photo ladder its longer clock, and keep the usual 15s otherwise", () => {
    const clue = { id: "x", image: "i", name: "Peru", tag: "South America", credit: { artist: "", license: "", licenseUrl: "", source: "" }, answerId: "pe", aliases: [] };
    const clues = Array.from({ length: 8 }, (_, i) => ({ ...clue, id: `x${i}` }));
    assert.equal(newRoom("BCDF", "country", "", clues, [], 0, clockFor(country) * 1000).clueMs, 24_000);
    assert.equal(newRoom("BCDF", "athlete", "", clues, [], 0).clueMs, ROOM.clueMs);
    // A guess at 20s still counts in a 24s room.
    let room = newRoom("BCDF", "country", "", clues, [{ id: "pe", name: "Peru", aliases: [] }], 0, 24_000);
    room = apply(room, { type: "join", name: "A", token: "ta", newId: "a" }, 0).room;
    room = apply(room, { type: "join", name: "B", token: "tb", newId: "b" }, 0).room;
    room = apply(room, { type: "start", playerId: "a" }, 0).room;
    const r = apply(room, { type: "guess", playerId: "b", index: 0, text: "peru", ms: 20_000 }, room.at + 20_000);
    assert.equal(r.replies[0]?.reply.t, "correct");
  });
});

describe("country levels", () => {
  // A ladder plays at its country's level: that of its flag.
  const items: Item[] = COUNTRIES.map((c) => {
    const t = countryPhotoTags(c, "flag");
    return { id: c.id, answerId: c.id, facets: { ...facetsOf(c), level: [t.level], reach: [t.reach] }, rating: 1500 };
  });

  it("tags each photo by its country and kind", () => {
    const jp = COUNTRIES.find((c) => c.id === "JP")!;
    const ma = COUNTRIES.find((c) => c.id === "MA")!;
    const td = COUNTRIES.find((c) => c.id === "TD")!;
    assert.deepEqual(countryPhotoTags(jp, "flag"), { level: "easy", reach: "global" });
    assert.deepEqual(countryPhotoTags(jp, "food"), { level: "medium", reach: "global" });
    assert.deepEqual(countryPhotoTags(jp, "street"), { level: "hard", reach: "global" });
    assert.deepEqual(countryPhotoTags(ma, "landmark"), { level: "medium", reach: "global" });
    assert.deepEqual(countryPhotoTags(td, "flag"), { level: "hard", reach: "africa" });
    assert.ok([...EASY_COUNTRIES].every((id) => KNOWN.has(id)));
    assert.deepEqual(DAILY_COUNTRY_KINDS, ["landmark", "flag", "map"]);
  });

  it("plays the well-known countries in Mix and the daily, each level on its own, every country once a continent is picked", () => {
    const mix = poolFor(items, country, parseChoice(country, new URLSearchParams("")));
    const easy = poolFor(items, country, parseChoice(country, new URLSearchParams("level=easy")));
    const medium = poolFor(items, country, parseChoice(country, new URLSearchParams("level=medium")));
    const hard = poolFor(items, country, parseChoice(country, new URLSearchParams("level=hard")));
    assert.equal(mix.length, 50);
    assert.equal(easy.length, EASY_COUNTRIES.size);
    assert.equal(medium.length, 50 - EASY_COUNTRIES.size);
    assert.equal(hard.length, COUNTRIES.length - 50);
    assert.equal(poolFor(items, country, parseChoice(country, new URLSearchParams("continent=africa"))).length, COUNTRIES.filter((c) => c.continent === "africa").length);
    for (let day = 1; day < 20; day++) for (const x of dailyRound(items, country, day)) assert.ok(KNOWN.has(x.id));
    assert.equal(describeChoice(country, parseChoice(country, new URLSearchParams("level=hard&continent=africa"))), "Africa · Geography nerd");
  });

  it("spreads a round across continents", () => {
    const round = dailyRound(items, country, 7);
    const per = new Map<string, number>();
    for (const x of round) per.set(x.facets.continent[0], (per.get(x.facets.continent[0]) ?? 0) + 1);
    assert.ok(Math.max(...per.values()) <= 4);
  });

  it("says countries, not countrys", () => {
    assert.equal(plural(country), "countries");
    assert.equal(plural(SETUPS.athlete), "athletes");
  });
});

describe("country library sync", () => {
  it("loads every country and its photos, kinds included, and drops photos taken out of the list", () => {
    const db = openDb(":memory:");
    const photos = [...(["street", "food", "landmark", "flag"] as const).map((k, i) => photo("JP", k, i)), photo("TL", "flag", 0)];
    syncCountries(db, photos);
    const rows = queryClues(db, SECTION);
    assert.equal(rows.length, 5);
    assert.equal(rows.find((r) => r.clueId === photos[0].id)?.kind, "street");
    assert.equal(rows.find((r) => r.answerId === answerIdFor("JP"))?.name, "Japan");
    syncCountries(db, photos.slice(1));
    assert.equal(queryClues(db, SECTION).length, 4);
    assert.ok(db instanceof DatabaseSync);
  });
});
