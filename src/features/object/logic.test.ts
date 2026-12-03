import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { judge } from "../../lib/guess/judge.ts";
import { describe as describeChoice, parseChoice, searchOptions } from "../guess/logic.ts";
import { SETUPS } from "../guess/setups.ts";
import { CATEGORIES, THEMES } from "./categories.ts";
import { pickFocus } from "./focus.ts";
import { facetsOf } from "./library.ts";
import { objectTags } from "../guess/levels.ts";
import { levelsFor } from "../guess/logic.ts";
import { OBJECTS } from "./objects.ts";

const setup = SETUPS.object;
const find = (id: string) => OBJECTS.find((o) => o.id === id)!;

describe("the object library", () => {
  it("has about a thousand objects, everyday and odd", () => {
    assert.ok(OBJECTS.length >= 1000, `${OBJECTS.length} objects`);
    assert.ok(OBJECTS.filter((o) => o.tier === "everyday").length >= 400);
    assert.ok(OBJECTS.filter((o) => o.tier === "odd").length >= 400);
  });

  it("fills every category", () => {
    for (const c of CATEGORIES) assert.ok(OBJECTS.filter((o) => o.categories.includes(c.id)).length >= 20, c.id);
  });

  it("puts every category in exactly one of six themes", () => {
    assert.equal(THEMES.length, 6);
    const themed = THEMES.flatMap((t) => t.values);
    assert.equal(themed.length, CATEGORIES.length);
    assert.deepEqual([...themed].sort(), CATEGORIES.map((c) => c.id).sort());
  });

  it("has unique ids and never uses another object's name as an other name", () => {
    assert.equal(new Set(OBJECTS.map((o) => o.id)).size, OBJECTS.length);
    const names = new Set(OBJECTS.map((o) => o.name.toLowerCase()));
    for (const o of OBJECTS) for (const a of o.aliases) assert.ok(!names.has(a.toLowerCase()), `${o.id}: ${a}`);
  });

  it("merges an object listed in several categories", () => {
    assert.deepEqual(find("teapot").categories, ["kitchen", "bar", "asian"]);
    assert.ok(find("teapot").aliases.includes("clay teapot"));
  });

  it("accepts other names, UK/US words and short plurals", () => {
    const whisk = find("whisk");
    assert.ok(judge("egg beater", { ...whisk, id: whisk.id }).correct);
    assert.ok(judge("whisks", { ...whisk, id: whisk.id }).correct);
    const torch = find("flashlight");
    assert.ok(judge("torch", { ...torch, id: torch.id }).correct);
    assert.ok(!judge("pan", { ...find("frying-pan") }).correct);
  });

  it("tags objects for the filters", () => {
    assert.deepEqual(facetsOf(find("abacus")), { category: ["school", "money", "vintage", "asian"] });
  });

  it("makes the first everyday things of each category Easy, other everyday things Medium and odd things Hard", () => {
    const tags = objectTags(OBJECTS);
    assert.equal(tags.size, OBJECTS.length);
    assert.equal(tags.get("whisk")?.level, "easy");
    assert.equal(tags.get("muffin-tin")?.level, "medium");
    assert.equal(tags.get("mandoline")?.level, "hard");
    assert.equal(tags.get("abacus")?.reach, "global");
    const easy = [...tags.values()].filter((t) => t.level === "easy").length;
    assert.ok(easy >= 200 && easy <= 320, String(easy));
  });
});

describe("the Guess the Object setup", () => {
  it("offers every category, with Easy everyday and Hard odd", () => {
    assert.equal(setup.facets[0].options?.length, CATEGORIES.length);
    assert.deepEqual(
      levelsFor(setup).map((l) => l.id),
      ["mix", "easy", "medium", "hard"],
    );
    assert.equal(setup.clue.reveal, "zoom");
    assert.equal(setup.clue.zoom?.steps, 4);
  });

  it("has quick picks that are valid choices", () => {
    for (const p of setup.quickPicks ?? []) {
      const c = parseChoice(setup, new URLSearchParams(p.query));
      assert.ok(c.facets.category?.length, p.label);
      assert.notEqual(describeChoice(setup, c), "Everything", p.label);
    }
  });

  it("finds categories by search", () => {
    assert.equal(searchOptions(setup, "kitch")[0].id, "kitchen");
    assert.ok(searchOptions(setup, "sewing").some((o) => o.id === "arts"));
  });
});

describe("the zoom's focus point", () => {
  it("starts on the most detailed patch", () => {
    const w = 40;
    const h = 30;
    const detail = new Array(w * h).fill(0);
    for (let y = 2; y < 8; y++) for (let x = 28; x < 36; x++) detail[y * w + x] = 100;
    const [fx, fy] = pickFocus(detail, w, h, 4);
    // The view at 4x around (fx, fy) covers x 28–36, y 2–8.
    const view = (f: number, n: number) => [(f - f / 4) * n, (f - f / 4) * n + n / 4];
    const [x0, x1] = view(fx, w);
    const [y0, y1] = view(fy, h);
    assert.ok(x0 <= 30 && x1 >= 34, `x ${x0}–${x1}`);
    assert.ok(y0 <= 4 && y1 >= 6, `y ${y0}–${y1}`);
  });

  it("stays central on a flat photo", () => {
    const [fx, fy] = pickFocus(new Array(64 * 48).fill(1), 64, 48, 4.5);
    assert.ok(Math.abs(fx - 0.5) < 0.05 && Math.abs(fy - 0.5) < 0.05, `${fx}, ${fy}`);
  });
});
