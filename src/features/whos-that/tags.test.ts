import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXCLUDED_JOB, MUSICAL_GROUP, decadesPlayed, genderTag, genreBuckets, isSeniorTeam, positionLabel } from "./tags.ts";
import { knownWidely, knownWorldwide, nameCounts, singleNames } from "./logic.ts";

describe("people tags", () => {
  it("keeps senior teams and drops youth and reserve sides", () => {
    for (const t of ["FC Barcelona", "Arsenal F.C.", "Argentina national football team", "Los Angeles Lakers", "Real Madrid CF"]) assert.ok(isSeniorTeam(t), t);
    for (const t of ["FC Barcelona B", "Real Madrid Castilla", "England national under-21 football team", "Ajax Youth Academy", "Jong Ajax", "Bayern Munich II", "Juventus Primavera"])
      assert.ok(!isSeniorTeam(t), t);
  });

  it("groups football positions into four and keeps other sports' names", () => {
    assert.equal(positionLabel("centre-back", "Football"), "Defender");
    assert.equal(positionLabel("left winger", "Football"), "Forward");
    assert.equal(positionLabel("defensive midfielder", "Football"), "Midfielder");
    assert.equal(positionLabel("goalkeeper", "Football"), "Goalkeeper");
    assert.equal(positionLabel("point guard", "Basketball"), "Point guard");
    assert.equal(positionLabel("Q123", "Basketball"), null);
  });

  it("works out the decades played from team spells, or from the birth year without dates", () => {
    assert.deepEqual(decadesPlayed([{ from: 2004, to: 2021 }, { from: 2021, to: 2023 }, { from: 2023, to: null }], 1987, 2026), ["2000s", "2010s", "2020s"]);
    assert.deepEqual(decadesPlayed([{ from: null, to: null }], 1990, 2026), ["2010s", "2020s"]);
    assert.deepEqual(decadesPlayed([{ from: 1960, to: null }], 1940, 2026), ["1960s"], "an open spell from long ago doesn't run to today");
    assert.deepEqual(decadesPlayed([], null, 2026), []);
  });

  it("buckets genres and recognises bands", () => {
    assert.deepEqual(genreBuckets(["K-pop", "dance-pop", "hip hop music", "contemporary R&B"]), ["K-pop", "Dance & electronic", "Hip hop"]);
    assert.deepEqual(genreBuckets(["reggaeton", "Latin trap"]), ["Latin"]);
    assert.deepEqual(genreBuckets(["pop music"]), ["Pop"]);
    assert.ok(MUSICAL_GROUP.test("girl group") && MUSICAL_GROUP.test("boy band") && MUSICAL_GROUP.test("musical group"));
    assert.ok(!MUSICAL_GROUP.test("ethnic group") && !MUSICAL_GROUP.test("political party"));
    assert.equal(genderTag(["Q6581072"]), "women");
    assert.equal(genderTag([]), null);
  });

  it("recognises occupations that keep someone out of the game", () => {
    assert.ok(EXCLUDED_JOB.test("pornographic film actor") && EXCLUDED_JOB.test("AV actress"));
    assert.ok(!EXCLUDED_JOB.test("actor") && !EXCLUDED_JOB.test("YouTuber"));
  });
});

describe("reach", () => {
  it("counts the hand-picked roster as known worldwide, and holds imports and Korean stars to the fame bar", () => {
    assert.ok(knownWorldwide({ korean: false, fame: 10 }));
    assert.ok(!knownWorldwide({ korean: true, fame: 10 }));
    assert.ok(!knownWorldwide({ korean: false, fame: 30, niches: ["nba"] }));
    assert.ok(knownWorldwide({ korean: false, fame: 80, niches: ["nba"] }));
    assert.ok(knownWidely({ korean: false, fame: 20, niches: ["youtubers"] }) && !knownWidely({ korean: false, fame: 6, niches: ["youtubers"] }));
  });
});

describe("one-name answers at scale", () => {
  it("gives the same answers from counts worked out once", () => {
    const lib = [
      { id: "1", name: "Bukayo Saka", category: "athletes" as const, korean: false },
      { id: "2", name: "Serena Williams", category: "athletes" as const, korean: false },
      { id: "3", name: "Venus Williams", category: "athletes" as const, korean: false },
    ];
    const counts = nameCounts(lib);
    for (const f of lib) assert.deepEqual(singleNames(f, counts), singleNames(f, lib));
    assert.deepEqual(singleNames(lib[0], counts), ["Bukayo", "Saka"]);
    assert.deepEqual(singleNames(lib[1], counts), ["Serena"]);
  });
});
