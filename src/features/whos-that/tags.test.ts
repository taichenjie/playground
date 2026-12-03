import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXCLUDED_JOB, MUSICAL_GROUP, decadesPlayed, genderTag, genreBuckets, isSeniorTeam, positionLabel } from "./tags.ts";
import { nameCounts, singleNames } from "./logic.ts";
import { faceTags } from "../guess/levels.ts";
import { countryById } from "../country/countries.ts";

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

describe("levels for faces", () => {
  const continentOf = (iso: string) => countryById(iso)?.continent;
  it("sets the level from fame, and tags people known only at home with their region", () => {
    assert.deepEqual(faceTags({ fame: 150, country: "kr", region: "korea" }, continentOf), { level: "easy", reach: "global" });
    assert.deepEqual(faceTags({ fame: 60, country: "us", region: "anglo" }, continentOf), { level: "medium", reach: "global" });
    assert.deepEqual(faceTags({ fame: 12, country: "kr", region: "korea" }, continentOf), { level: "hard", reach: "asia" });
    assert.deepEqual(faceTags({ fame: 12, country: "au", region: "anglo" }, continentOf), { level: "hard", reach: "oceania" });
    assert.deepEqual(faceTags({ fame: 12, country: "br", region: "latam" }, continentOf), { level: "hard", reach: "americas" });
    // No country: the old region tag decides, and an unknown one stays Global.
    assert.deepEqual(faceTags({ fame: 12, region: "europe" }, continentOf), { level: "hard", reach: "europe" });
    assert.deepEqual(faceTags({ fame: 12, region: "anglo" }, continentOf), { level: "hard", reach: "global" });
  });

  it("uses Wikipedia page views for the level when it has them, so a long-gone figure isn't Easy just for being in many languages", () => {
    const old = { fame: 200, country: "us", region: "anglo" };
    assert.equal(faceTags(old, continentOf).level, "easy");
    assert.deepEqual(faceTags(old, continentOf, 300), { level: "hard", reach: "global" });
    assert.equal(faceTags({ fame: 30, country: "gb", region: "anglo" }, continentOf, 8000).level, "easy");
    // Known in many languages: a lower Easy bar, since English views undercount them.
    assert.equal(faceTags({ fame: 150, country: "jm" }, continentOf, 2900).level, "easy");
    assert.equal(faceTags({ fame: 60, country: "jm" }, continentOf, 2900).level, "medium");
    assert.equal(faceTags({ fame: 30, country: "gb", region: "anglo" }, continentOf, 900).level, "medium");
    // No English article (0 views): fame decides.
    assert.equal(faceTags(old, continentOf, 0).level, "easy");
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
