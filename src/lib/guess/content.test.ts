import assert from "node:assert/strict";
import { test } from "node:test";
import { CONTENT, checkContent, showsName } from "./content.ts";
import { blankVerdict } from "../../features/brand/blank.ts";

const read = (...words: string[]) => words.map((text) => ({ text, height: 0.1 }));

test("reads the answer's name in a photo, even run together or one letter off", () => {
  assert.ok(showsName(read("CES 2012", "Haier"), ["Haier"]));
  assert.ok(showsName(read("Coca:Gola"), ["Coca-Cola"]));
  assert.ok(showsName(read("BURGER", "KING"), ["Burger King"]));
  assert.ok(!showsName(read("EXIT"), ["Mute swan", "swan"]));
  // Short names and other words don't count.
  assert.ok(!showsName(read("GU"), ["GU"]));
  assert.ok(!showsName(read("Hairdryer"), ["Haier"]));
});

test("a photo fails when it doesn't look like its answer, looks generic, or shows the name", () => {
  const rules = CONTENT.animals.rules;
  const swan = { rank: 1, sims: { answer: 30, kind: 28, scenes: [20, 22] }, text: [] };
  const scenes = ["a sunset", "a bridge"];
  assert.deepEqual(checkContent(swan, ["Mute swan"], rules, scenes), []);
  assert.equal(checkContent({ ...swan, rank: 400 }, ["Mute swan"], { ...rules, maxRank: 100 }, scenes).length, 1);
  assert.match(checkContent({ ...swan, sims: { answer: 20, kind: 21, scenes: [20, 26] } }, ["Mute swan"], rules, scenes)[0], /generic scene \(a bridge/);
  // An obscure dish the matcher doesn't know still passes as food.
  assert.deepEqual(checkContent({ ...swan, sims: { answer: 18, kind: 29, scenes: [20, 22] } }, ["Mute swan"], rules, scenes), []);
  assert.deepEqual(checkContent({ ...swan, text: read("Mute Swan", "Cygnus olor") }, ["Mute swan"], rules, scenes), ["shows the name"]);
});

test("a blank logo plays only with a design left and the name gone", () => {
  const ok = { words: 1, area: 0.2, around: 0.3, plain: false, readable: false };
  assert.deepEqual(blankVerdict(ok), []);
  assert.deepEqual(blankVerdict({ ...ok, area: 0.005 }), ["wordmark only"]);
  assert.deepEqual(blankVerdict({ ...ok, plain: true }), ["plain block left"]);
  assert.deepEqual(blankVerdict({ ...ok, around: 0.95 }), ["only a frame left"]);
  assert.deepEqual(blankVerdict({ ...ok, readable: true }), ["name still readable"]);
  // A symbol with no lettering plays as it is.
  assert.deepEqual(blankVerdict({ ...ok, words: 0, around: 0 }), []);
});
