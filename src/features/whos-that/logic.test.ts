import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_SCORE,
  SECONDS,
  TIERS,
  judge,
  normalize,
  pointsFor,
  rankFor,
  singleNames,
  slips,
  summarize,
  tierAt,
  tile,
  type Category,
} from "./logic.ts";

describe("judging answers", () => {
  const swift = { id: "ts", name: "Taylor Swift", aliases: ["테일러 스위프트"] };
  const son = { id: "son", name: "Son Heung-min", aliases: ["Heung-min Son", "손흥민", "Sonny"] };
  const messi = { id: "messi", name: "Lionel Messi", aliases: ["Messi"] };
  const taemin = { id: "tm", name: "Lee Taemin", aliases: [] };
  const lisa = { id: "lisa", name: "Lisa (rapper)", aliases: ["Lalisa Manobal"] };
  const kimJiwon = { id: "kjw", name: "Kim Ji-won", aliases: [] };
  const kimJiwoo = { id: "kjwoo", name: "Kim Ji-woo", aliases: [] };
  const ok = (g: string, face: typeof swift, everyone = [swift, son, messi, taemin, lisa, kimJiwon, kimJiwoo]) => judge(g, face, everyone);

  it("counts slips, with a swap as one", () => {
    assert.equal(slips("swift", "swift"), 0);
    assert.equal(slips("swist", "swift"), 1);
    assert.equal(slips("siwft", "swift"), 1);
    assert.equal(normalize("Beyoncé"), "beyonce");
  });

  it("forgives small typos in a full name", () => {
    assert.deepEqual(ok("taylor swift", swift), { correct: true, forgiven: false });
    assert.deepEqual(ok("taylor swist", swift), { correct: true, forgiven: true });
    assert.ok(ok("tayler swiftt", swift).correct);
    assert.ok(ok("TAYLOR SWIFT!!", swift).correct);
    assert.ok(!ok("tailer swizt", swift).correct, "two slips in a five-letter word is too many");
    assert.ok(!ok("Taylor Swfit Smith", swift).correct);
    assert.ok(!ok("Trevor Naoh", { id: "tn", name: "Trevor Noah", aliases: [] }).correct, "short words must be exact");
  });

  it("needs the whole name", () => {
    assert.ok(!ok("taylor", swift).correct);
    assert.ok(!ok("swift", swift).correct);
    assert.ok(!ok("Heung-min", son).correct);
    assert.ok(ok("Messi", messi).correct, "listed nicknames count on their own");
  });

  it("accepts any word order, spacing, stage names and Korean names", () => {
    assert.ok(ok("Taemin Lee", taemin).correct);
    assert.ok(ok("son heungmin", son).correct);
    assert.ok(ok("son heung min", son).correct);
    assert.ok(ok("손흥민", son).correct);
    assert.ok(ok("Sonny", son).correct);
    assert.ok(ok("lisa", lisa).correct);
    assert.ok(ok("Lalisa Manobel", lisa).correct);
    assert.ok(!ok("lise", lisa).correct, "short names must be exact");
  });

  it("rejects a typo that is as close to someone else", () => {
    assert.ok(ok("Kim Ji-won", kimJiwon).correct);
    assert.ok(!ok("Kim Ji-wom", kimJiwon).correct || !ok("Kim Ji-wom", kimJiwoo).correct);
    assert.ok(!ok("Kim Ji-woo", kimJiwon).correct, "another person's exact name");
  });
});

describe("scoring", () => {
  const ans = (seconds: number, hint = false, correct = true) => ({ correct, seconds, hint, guesses: 1 });

  it("gives fixed points per speed tier, fastest first", () => {
    assert.equal(tierAt(0.4).id, "lightning");
    assert.equal(tierAt(2).id, "lightning");
    assert.equal(tierAt(2.01).id, "blazing");
    assert.equal(tierAt(9).id, "steady");
    assert.equal(tierAt(SECONDS).id, "buzzer");
    assert.equal(pointsFor(ans(1)), 250);
    assert.equal(pointsFor(ans(5)), 160);
    assert.equal(pointsFor(ans(14.9)), 100);
    for (let i = 1; i < TIERS.length; i++) assert.ok(TIERS[i].points < TIERS[i - 1].points);
  });

  it("halves for a hint and scores misses zero", () => {
    assert.equal(pointsFor(ans(1, true)), 125);
    assert.equal(pointsFor(ans(3, false, false)), 0);
    assert.equal(tile(ans(1)), "🟨");
    assert.equal(tile(ans(3, false, false)), "⬛");
    assert.equal(MAX_SCORE, 2500);
  });

  it("summarizes a round", () => {
    const s = summarize([ans(1), ans(3), ans(5, false, false), ans(8, true), ans(1.5)]);
    assert.equal(s.right, 4);
    assert.equal(s.score, 250 + 200 + 65 + 250);
    assert.equal(s.fastest, 1);
    assert.equal(s.average, (1 + 3 + 8 + 1.5) / 4);
    assert.equal(s.bestRun, 2);
    assert.equal(s.hints, 1);
    assert.equal(s.counts.get("lightning"), 2);
    assert.equal(rankFor(2500), "Face oracle");
    assert.equal(rankFor(0), "Who are these people?");
  });
});

describe("one-name answers", () => {
  const p = (id: string, name: string, extra: Partial<{ category: Category; korean: boolean; country: string }> = {}) => ({
    id,
    name,
    category: "athletes" as Category,
    korean: false,
    ...extra,
  });
  const lib = [
    p("km", "Kylian Mbappé"),
    p("es", "Ed Sheeran", { category: "singers" }),
    p("ts", "Taylor Swift", { category: "singers" }),
    p("sw", "Serena Williams"),
    p("vw", "Venus Williams"),
    p("kdb", "Kevin De Bruyne"),
    p("rdj", "Robert Downey Jr.", { category: "actors" }),
    p("shm", "Son Heung-min", { korean: true }),
    p("lcw", "Lee Chong Wei", { country: "my" }),
    p("di", "Diana, Princess of Wales", { category: "public" }),
    p("mt", "Mike Tyson"),
    p("tf", "Tyson Fury"),
  ];
  const one = (id: string) => singleNames(lib.find((x) => x.id === id)!, lib);
  it("accepts a distinctive first name or surname", () => {
    assert.deepEqual(one("km"), ["Kylian", "Mbappé"]);
    assert.deepEqual(one("kdb"), ["De Bruyne"]);
    assert.deepEqual(one("rdj"), ["Downey"]);
  });
  it("refuses short, everyday or shared names", () => {
    assert.deepEqual(one("es"), ["Sheeran"], "Ed is too short");
    assert.deepEqual(one("ts"), ["Swift"], "Taylor is an everyday first name");
    assert.deepEqual(one("sw"), ["Serena"], "Williams is shared with Venus (and common)");
    assert.deepEqual(one("mt"), [], "Mike is everyday, Tyson is Tyson Fury's first name");
  });
  it("needs the full name for family-name-first names and titles", () => {
    assert.deepEqual(one("shm"), []);
    assert.deepEqual(one("lcw"), []);
    assert.deepEqual(one("di"), []);
  });
});
