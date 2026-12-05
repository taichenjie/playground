import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FREE_ROUNDS_PER_DAY, parsePractice, roundsLeft, roundsLeftLabel, spendRound } from "./practice.ts";

describe("free-play allowance", () => {
  it("starts each day with three rounds", () => {
    assert.equal(FREE_ROUNDS_PER_DAY, 3);
    assert.equal(roundsLeft(null, 12), 3);
    assert.equal(roundsLeft({ day: 11, used: 3 }, 12), 3);
  });

  it("counts down as rounds start and stops at zero", () => {
    let p = spendRound(null, 12);
    assert.deepEqual(p, { day: 12, used: 1 });
    assert.equal(roundsLeft(p, 12), 2);
    p = spendRound(spendRound(p, 12), 12);
    assert.equal(roundsLeft(p, 12), 0);
    assert.equal(roundsLeft(spendRound(p, 12), 12), 0);
  });

  it("resets on a new day", () => {
    assert.deepEqual(spendRound({ day: 11, used: 3 }, 12), { day: 12, used: 1 });
  });

  it("ignores malformed storage", () => {
    assert.equal(parsePractice(null), null);
    assert.equal(parsePractice("3"), null);
    assert.equal(parsePractice({ day: 12, used: -1 }), null);
    assert.equal(parsePractice({ day: "12", used: 1 }), null);
    assert.deepEqual(parsePractice({ day: 12, used: 2 }), { day: 12, used: 2 });
  });

  it("labels what's left", () => {
    assert.equal(roundsLeftLabel(2), "2 of 3 free rounds left today");
    assert.equal(roundsLeftLabel(0), "No free rounds left today");
  });
});
