import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { judge } from "../../lib/guess/judge.ts";
import { matchesFilter } from "../../lib/guess/filters.ts";
import { libraryFilter, parseChoice } from "../guess/logic.ts";
import { SETUPS } from "../guess/setups.ts";
import animals from "./animals.json" with { type: "json" };
import { bestFocus, easinessFor, facetsOf, type Animal } from "./logic.ts";
import { CATEGORIES, THEMES, rosterEntries } from "./roster.ts";

const { animal } = SETUPS;
const list = animals as Animal[];

describe("the animal roster", () => {
  it("files every animal under a known category, once", () => {
    const entries = rosterEntries();
    assert.ok(entries.length >= 800);
    const ids = new Set(CATEGORIES.map((c) => c.id));
    for (const e of entries) assert.ok(ids.has(e.category), e.title);
    const names = entries.map((e) => e.name.toLowerCase());
    assert.equal(new Set(names).size, names.length, "two animals share a shown name");
  });

  it("reads shown names, titles, other names and regions from a line", () => {
    const elephant = rosterEntries().find((e) => e.name === "African elephant")!;
    assert.equal(elephant.title, "African bush elephant");
    assert.deepEqual(elephant.aliases, ["elephant"]);
    assert.deepEqual(elephant.regions, ["af"]);
    assert.equal(rosterEntries().find((e) => e.title === "Bongo (antelope)")?.name, "Bongo");
  });

  it("gives every theme categories and every category a theme", () => {
    for (const t of THEMES) assert.ok(CATEGORIES.some((c) => c.theme === t.id), t.id);
  });

  it("has found every animal on Wikidata, each once", () => {
    assert.ok(list.length >= 800);
    assert.equal(new Set(list.map((a) => a.qid)).size, list.length);
  });
});

describe("filters", () => {
  const lion = list.find((a) => a.name === "Lion")!;
  const beagle = list.find((a) => a.name === "Beagle")!;
  const item = (a: Animal, kind: "adult" | "baby") => ({ ...facetsOf(a), photo: [kind] });

  it("tags an animal with its category, theme and regions", () => {
    assert.deepEqual(facetsOf(lion), { category: ["wild-cats"], theme: ["mammals"], region: ["af", "as"], pool: ["main"] });
    assert.deepEqual(facetsOf(beagle).pool, ["breeds"]);
  });

  it("plays grown animals and no breeds in the random mix", () => {
    const mix = libraryFilter(animal, parseChoice(animal, new URLSearchParams("")));
    assert.ok(matchesFilter(item(lion, "adult"), mix));
    assert.ok(!matchesFilter(item(lion, "baby"), mix));
    assert.ok(!matchesFilter(item(beagle, "adult"), mix));
  });

  it("plays breeds when their category is picked, and young photos for Baby animals", () => {
    assert.ok(matchesFilter(item(beagle, "adult"), libraryFilter(animal, parseChoice(animal, new URLSearchParams("category=dog-breeds")))));
    const babies = libraryFilter(animal, parseChoice(animal, new URLSearchParams("photo=baby")));
    assert.ok(matchesFilter(item(lion, "baby"), babies));
    assert.ok(!matchesFilter(item(lion, "adult"), babies));
  });

  it("only offers quick picks that are valid links", () => {
    for (const p of animal.quickPicks ?? []) {
      const c = parseChoice(animal, new URLSearchParams(p.query));
      assert.ok(Object.keys(c.facets).length > 0, p.label);
      for (const [facet, values] of Object.entries(c.facets)) assert.equal(values.length, new URLSearchParams(p.query).get(facet)!.split(",").length, p.label);
    }
  });
});

describe("answers", () => {
  const names = list.map((a) => ({ id: a.id, name: a.name, aliases: a.aliases }));
  const named = (n: string) => names.find((a) => a.name === n)!;

  it("accepts the everyday name, the group word and the scientific name", () => {
    assert.ok(judge("elephant", named("African elephant"), names).correct);
    assert.ok(judge("penguin", named("Emperor penguin"), names).correct);
    assert.ok(judge("Panthera leo", named("Lion"), names).correct);
    assert.ok(judge("mountain lion", named("Cougar"), names).correct);
    assert.ok(!judge("tiger", named("Lion"), names).correct);
    assert.ok(!judge("panda", named("Red panda"), names).correct);
  });

  it("forgives a small typo", () => {
    assert.ok(judge("girafe", named("Giraffe"), names).correct);
    assert.ok(judge("binturung", named("Binturong"), names).correct);
  });
});

describe("difficulty", () => {
  it("makes better-known animals easier and young photos a little harder", () => {
    assert.ok(easinessFor(0.9, "adult") > easinessFor(0.2, "adult"));
    assert.ok(easinessFor(0.9, "baby") < easinessFor(0.9, "adult"));
    assert.equal(easinessFor(0.05, "baby"), 0);
  });

  it("lists well-known animals as better known than rare ones", () => {
    const fame = (n: string) => list.find((a) => a.name === n)!.fame;
    assert.ok(fame("Lion") > fame("Binturong"));
    assert.ok(fame("Emperor penguin") > fame("Sunda pangolin"));
  });
});

describe("where the zoom starts", () => {
  it("finds the most detailed patch", () => {
    const size = 40;
    const edges = new Array(size * size).fill(1);
    for (let y = 8; y < 14; y++) for (let x = 26; x < 32; x++) edges[y * size + x] = 50;
    const [x, y] = bestFocus(edges, size, 8);
    assert.ok(x > 0.6 && x < 0.8, `x ${x}`);
    assert.ok(y > 0.15 && y < 0.35, `y ${y}`);
  });

  it("leans to the middle when the photo is evenly detailed", () => {
    assert.deepEqual(bestFocus(new Array(30 * 30).fill(5), 30, 6), [0.5, 0.5]);
  });
});
