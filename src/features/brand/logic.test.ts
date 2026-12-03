import assert from "node:assert/strict";
import { test } from "node:test";
import { TILE_GRID, tilesOpen } from "../guess/logic.ts";
import { SETUPS } from "../guess/setups.ts";
import { BRAND_CATEGORIES, LEAGUES, LEAGUE_OPTIONS, PICKER_THEMES, brandTag, regionOf } from "./categories.ts";
import { cleanAliases, parseCatalog, pickLogo, teamAliases } from "./logic.ts";
import { brandTags } from "../guess/levels.ts";
import { CATALOG } from "../../../scripts/brand-catalog.ts";

test("brand list entries read into name, accepted names and Wikipedia title", () => {
  const [a, b] = parseCatalog({ snacks: "Kit Kat|KitKat; Mars@Mars (chocolate bar)" });
  assert.deepEqual(a, { name: "Kit Kat", aliases: ["KitKat"], title: "Kit Kat", category: "snacks" });
  assert.deepEqual(b, { name: "Mars", aliases: [], title: "Mars (chocolate bar)", category: "snacks" });
});

test("the brand list only uses known categories, skips alcohol and tobacco, and has no empty entries", () => {
  const ids = new Set(BRAND_CATEGORIES.map((c) => c.id));
  const entries = parseCatalog(CATALOG);
  assert.ok(entries.length > 800);
  for (const e of entries) {
    assert.ok(ids.has(e.category), e.category);
    assert.ok(e.name && e.title, JSON.stringify(e));
    assert.doesNotMatch(e.name, /\b(beer|whisky|whiskey|vodka|wine|marlboro|cigarette)\b/i);
  }
});

test("every category belongs to a theme, and every league to a category and a menu option", () => {
  const themed = new Set(PICKER_THEMES.flatMap((t) => t.values));
  for (const c of BRAND_CATEGORIES) assert.ok(themed.has(c.id), c.id);
  for (const l of LEAGUES) {
    assert.ok(BRAND_CATEGORIES.some((c) => c.id === l.category), l.id);
    assert.ok(LEAGUE_OPTIONS.some((o) => o.id === l.id), l.id);
  }
});

test("fame sets the level; well-known brands are global, the rest take their home region", () => {
  assert.deepEqual(brandTags({ fame: 120, regions: ["japan"] }), { level: "easy", reach: "global" });
  assert.deepEqual(brandTags({ fame: 40, regions: [] }), { level: "medium", reach: "global" });
  assert.deepEqual(brandTags({ fame: 10, regions: ["korea"] }), { level: "hard", reach: "asia" });
  assert.deepEqual(brandTags({ fame: 10, regions: ["europe"] }), { level: "hard", reach: "europe" });
  // A brand at home in two regions is known more widely.
  assert.deepEqual(brandTags({ fame: 10, regions: ["europe", "america"] }), { level: "hard", reach: "global" });
});

test("accepted names drop repeats and the answer itself", () => {
  assert.deepEqual(cleanAliases("Coca-Cola", ["Coca Cola", "Coke", "coke", "C"]), ["Coke"]);
});

test("a crest beats a wordmark, and a light-background version beats a white one", () => {
  assert.equal(pickLogo(["Austin FC wordmark green.svg", "Austin FC crest.svg"]), "Austin FC crest.svg");
  assert.equal(pickLogo(["Houston Dynamo FC 2021 wordmark white.svg", "Houston Dynamo FC 2021 wordmark black.svg"]), "Houston Dynamo FC 2021 wordmark black.svg");
  assert.equal(pickLogo(["Only wordmark.svg"]), "Only wordmark.svg");
  assert.equal(pickLogo([]), null);
});

test("teams can be named without club words, or by their nickname", () => {
  assert.deepEqual(teamAliases("Liverpool F.C.", false), ["Liverpool"]);
  assert.deepEqual(teamAliases("FC Bayern Munich", false), ["Bayern Munich"]);
  assert.deepEqual(teamAliases("Juventus FC", false), ["Juventus"]);
  assert.deepEqual(teamAliases("Boston Red Sox", true), ["Sox", "Red Sox"]);
  assert.deepEqual(teamAliases("Chicago Bulls", true), ["Bulls"]);
});

test("regions come from the home country", () => {
  assert.deepEqual(regionOf(["Q17"]), ["japan"]);
  assert.deepEqual(regionOf(["Q334", "Q145"]), ["europe", "sea"]);
  assert.deepEqual(regionOf(["Q148"]), []);
});

test("the tag names the kind of brand, and the league for a football club", () => {
  assert.equal(brandTag("sportswear", undefined), "Sportswear brand");
  assert.equal(brandTag("football", "serie-a"), "Football club · Serie A");
  assert.equal(brandTag("basketball", "nba"), "Basketball team");
});

test("logo tiles lift a quarter more each step, the same for everyone, all by the last", () => {
  const steps = SETUPS.brand.clue.zoom!.steps!;
  const n = TILE_GRID * TILE_GRID;
  let before = new Set<number>();
  for (let s = 1; s <= steps; s++) {
    const open = tilesOpen("abc", s, steps);
    assert.equal(open.size, Math.round((n * s) / steps));
    for (const t of before) assert.ok(open.has(t), "a lifted tile stays lifted");
    before = open;
  }
  assert.equal(before.size, n);
  assert.deepEqual([...tilesOpen("abc", 2, steps)], [...tilesOpen("abc", 2, steps)]);
  assert.notDeepEqual([...tilesOpen("abc", 1, steps)].sort(), [...tilesOpen("xyz", 1, steps)].sort());
});
