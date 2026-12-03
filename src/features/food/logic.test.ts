import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { openDb, queryClues } from "../../lib/guess/db.ts";
import { judge } from "../../lib/guess/judge.ts";
import { dailyRound, parseChoice, poolFor, type Item } from "../guess/logic.ts";
import { SETUPS } from "../guess/setups.ts";
import { SOURCES } from "../../../scripts/food-catalog.ts";
import { CUISINES, FOOD_CATEGORIES, FOOD_THEMES, PICKER_THEMES, foodTag } from "./categories.ts";
import { SECTION, answerIdFor, facetsOf, syncFoods, type FoodPhoto, type ImportedFood } from "./library.ts";
import { foodTags } from "../guess/levels.ts";
import { answerName, cleanAliases, cuisinesFor, goodAnswer, otherNumber } from "./logic.ts";

const food = SETUPS.food;

describe("food categories", () => {
  it("puts every category in exactly one theme, and every theme has categories", () => {
    assert.equal(new Set(FOOD_CATEGORIES.map((c) => c.id)).size, FOOD_CATEGORIES.length);
    for (const c of FOOD_CATEGORIES) assert.ok(FOOD_THEMES.some((t) => t.id === c.theme), c.id);
    for (const t of PICKER_THEMES) assert.ok(t.values.length > 0, t.id);
    assert.equal(PICKER_THEMES.flatMap((t) => t.values).length, FOOD_CATEGORIES.length);
  });

  it("has an import source for every category", () => {
    assert.deepEqual(
      SOURCES.map((s) => s.category),
      FOOD_CATEGORIES.map((c) => c.id),
    );
    for (const s of SOURCES) assert.ok(s.roots.length > 0, s.category);
  });

  it("offers only the agreed cuisines", () => {
    assert.deepEqual(CUISINES.map((c) => c.id).sort(), [
      "american", "asian", "british", "chinese", "european", "indian", "italian", "japanese", "korean", "mexican", "southeast-asian", "thai", "vietnamese",
    ]);
  });

  it("quick picks only use real categories and cuisines", () => {
    for (const p of food.quickPicks!) {
      const c = parseChoice(food, new URLSearchParams(p.query));
      const given = new URLSearchParams(p.query);
      for (const [facet, raw] of given) assert.equal(c.facets[facet]?.length, raw.split(",").length, `${p.label}: ${facet}`);
    }
  });
});

describe("never telling where a food comes from", () => {
  it("tags a food by its category only", () => {
    for (const c of FOOD_CATEGORIES) {
      const tag = food.tag({ category: [c.id], cuisine: ["japanese", "asian"], theme: [c.theme], tier: ["common"] });
      assert.equal(tag, foodTag(c.id));
      for (const cu of CUISINES) assert.ok(!tag.toLowerCase().includes(cu.label.toLowerCase()), `${c.id} tag mentions ${cu.label}`);
    }
  });

  it("gives a country cuisine only to a single origin, and a shared dish only its region", () => {
    const JAPAN = "Q17";
    const KOREA = "Q884";
    const THAILAND = "Q869";
    const MALAYSIA = "Q833";
    const ITALY = "Q38";
    const FRANCE = "Q142";
    const TURKEY = "Q43";
    const GREECE = "Q41";
    const continents = new Map([
      [ITALY, new Set(["Q46"])],
      [FRANCE, new Set(["Q46"])],
      [GREECE, new Set(["Q46"])],
      [TURKEY, new Set(["Q46", "Q48"])],
    ]);
    assert.deepEqual(cuisinesFor([JAPAN]), ["japanese", "asian"]);
    assert.deepEqual(cuisinesFor([THAILAND]), ["thai", "southeast-asian", "asian"]);
    assert.deepEqual(cuisinesFor([JAPAN, KOREA]), ["asian"]);
    assert.deepEqual(cuisinesFor([THAILAND, MALAYSIA]), ["southeast-asian", "asian"]);
    assert.deepEqual(cuisinesFor([ITALY], continents), ["italian", "european"]);
    assert.deepEqual(cuisinesFor([ITALY, FRANCE], continents), ["european"]);
    // Claimed across regions: no cuisine at all.
    assert.deepEqual(cuisinesFor([TURKEY, GREECE], continents), []);
    assert.deepEqual(cuisinesFor([JAPAN, ITALY], continents), []);
    assert.deepEqual(cuisinesFor([]), []);
  });
});

describe("accepted names", () => {
  it("uses a plant's common name, not its scientific one", () => {
    assert.equal(answerName("Nephelium lappaceum", true, ["rambutan", "Nephelium lappaceum L."]), "Rambutan");
    assert.equal(answerName("durian", true, ["Durio"]), "Durian");
    assert.equal(answerName("Ribes", true, []), null);
    assert.equal(answerName("Brassica rapa subsp. chinensis", true, ["bok choy", "pak choi"]), "Bok choy");
    assert.equal(answerName("ramen", false, []), "Ramen");
  });

  it("turns down generic names, whole classes and foods the game shouldn't show", () => {
    for (const bad of ["Meat", "Drinking water", "Spanish wine", "Chinese noodles", "German sausages", "Monkey brains"]) assert.equal(goodAnswer(bad), false, bad);
    for (const good of ["Peking duck", "Thai iced tea", "French fries", "Pho"]) assert.equal(goodAnswer(good), true, good);
  });

  it("switches the last word between singular and plural", () => {
    assert.equal(otherNumber("Taco"), "Tacos");
    assert.equal(otherNumber("Tacos"), "Taco");
    assert.equal(otherNumber("Spring roll"), "Spring rolls");
    assert.equal(otherNumber("Cherry"), "Cherries");
    assert.equal(otherNumber("Couscous"), null);
    assert.equal(otherNumber("寿司"), null);
  });

  it("keeps local names, drops generic words and other foods' names", () => {
    const all = ["Spring roll", "Egg roll", "Sushi"];
    const got = cleanAliases("Spring roll", ["Chun juan", "春卷", "noodles", "Egg roll", "spring roll", "Lumpia (Philippines)", "x"], all);
    assert.deepEqual(got, ["Spring rolls", "Chun juan", "春卷", "Lumpia"]);
  });

  it("judges a typed answer with local names and small typos", () => {
    const named = [
      { id: "a", name: "Pho", aliases: ["Phở"] },
      { id: "b", name: "Bibimbap", aliases: ["비빔밥"] },
      { id: "c", name: "Taco", aliases: cleanAliases("Taco", [], []) },
    ];
    assert.ok(judge("phở", named[0], named).correct);
    assert.ok(judge("bibimbab", named[1], named).correct);
    assert.ok(judge("비빔밥", named[1], named).correct);
    assert.ok(judge("tacos", named[2], named).correct);
    assert.equal(judge("pizza", named[2], named).correct, false);
  });
});

/* ---------- The library and rounds ---------- */

const foodsFor = (n: number): ImportedFood[] =>
  Array.from({ length: n }, (_, i) => ({
    qid: `Q${1000 + i}`,
    name: `Food ${i}`,
    aliases: [],
    category: FOOD_CATEGORIES[i % FOOD_CATEGORIES.length].id,
    cuisine: i % 3 === 0 ? ["japanese", "asian"] : [],
    fame: [80, 30, 5][i % 3],
    images: [`Food ${i}.jpg`],
  }));
const photosFor = (foods: ImportedFood[]): FoodPhoto[] =>
  foods.flatMap((f, i) =>
    [0, 1].map((k) => ({
      id: `${(i * 2 + k).toString(16)}`.padStart(10, "f"),
      food: f.qid,
      image: `foods/${f.qid}-${k}.webp`,
      file: `${f.name} ${k}.jpg`,
      credit: { artist: "A", license: "CC BY-SA 4.0", licenseUrl: "", source: "" },
      width: 720,
      height: 540,
      checks: { passed: true, failures: [] },
      status: "unreviewed" as const,
    })),
  );

describe("food library", () => {
  it("sets a level by fame, and a region from the cuisine for little-known food", () => {
    assert.deepEqual(foodTags({ fame: 120, cuisine: ["japanese", "asian"] }), { level: "easy", reach: "global" });
    assert.deepEqual(foodTags({ fame: 30, cuisine: [] }), { level: "medium", reach: "global" });
    assert.deepEqual(foodTags({ fame: 5, cuisine: ["japanese", "asian"] }), { level: "hard", reach: "asia" });
    assert.deepEqual(foodTags({ fame: 5, cuisine: ["mexican"] }), { level: "hard", reach: "americas" });
    assert.deepEqual(foodTags({ fame: 5, cuisine: [] }), { level: "hard", reach: "global" }, "fruit and spices are everywhere");
    const f = foodsFor(1)[0];
    assert.deepEqual(facetsOf(f), { category: ["noodles"], theme: ["dishes"], cuisine: ["japanese", "asian"] });
  });

  it("syncs foods and photos into the database, and only playable photos are served", () => {
    const db = openDb(":memory:");
    const foods = foodsFor(60);
    const photos = photosFor(foods);
    photos[0].checks = { passed: false, failures: ["blurred"] };
    photos[2].status = "rejected";
    assert.equal(syncFoods(db, foods, photos), true);
    assert.equal(syncFoods(db, foods, photos), false);
    const rows = queryClues(db, SECTION);
    assert.equal(rows.length, photos.length - 2);
    assert.ok(rows.every((r) => r.answerId.startsWith("food-")));
    // Every picture carries its level and region tag.
    const byQid = new Map(foods.map((f) => [answerIdFor(f.qid), f]));
    for (const r of rows) assert.deepEqual({ level: r.level, reach: r.reach }, foodTags(byQid.get(r.answerId)!));
    assert.equal(answerIdFor("Q1"), "food-Q1");
  });

  it("plays Easy and Medium food in Mix, and each level on its own", () => {
    const foods = foodsFor(90);
    const items: Item[] = foods.map((f) => ({ id: f.qid, answerId: f.qid, facets: { ...facetsOf(f), level: [foodTags(f).level], reach: [foodTags(f).reach] }, rating: 1500 }));
    const mix = poolFor(items, food, { facets: {}, level: "mix", count: 10 });
    const hard = poolFor(items, food, { facets: {}, level: "hard", count: 10 });
    const easy = poolFor(items, food, { facets: {}, level: "easy", count: 10 });
    assert.equal(mix.length, 60);
    assert.equal(easy.length, 30);
    assert.equal(hard.length, 30);
    assert.ok(mix.every((x) => x.facets.level[0] !== "hard"));
    const daily = dailyRound(items, food, 9);
    assert.equal(daily.length, 10);
    assert.ok(daily.every((x) => x.facets.level[0] !== "hard" && x.facets.reach[0] === "global"));
    // A spread: no more than three from one theme.
    const perTheme = new Map<string, number>();
    for (const x of daily) perTheme.set(x.facets.theme[0], (perTheme.get(x.facets.theme[0]) ?? 0) + 1);
    assert.ok([...perTheme.values()].every((n) => n <= 3));
  });

  it("filters by cuisine", () => {
    const items: Item[] = foodsFor(90).map((f) => ({ id: f.qid, answerId: f.qid, facets: { ...facetsOf(f), level: [foodTags(f).level], reach: [foodTags(f).reach] }, rating: 1500 }));
    // Every level once a filter is picked.
    const japanese = poolFor(items, food, parseChoice(food, new URLSearchParams("cuisine=japanese")));
    assert.equal(japanese.length, 30);
  });
});
