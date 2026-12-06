import assert from "node:assert/strict";
import { test } from "node:test";
import { DAILY, answerShape, commonsFile, dailyFit, fileNames, letterFeedback, pickDaily, ratingFor, shareText, weekdayOf, type Candidate, type Topic } from "./logic.ts";
import type { PictureLevel, Reach } from "../../lib/guess/levels.ts";

const make = (topic: string, n: number, level: PictureLevel, reach: Reach = "global"): Candidate[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${topic}-${level}-${reach}-${i}`, answerId: `${topic}-${level}-${reach}-${i}`, level, reach, rating: 1500 + i }));

const full = (): Partial<Record<Topic, Candidate[]>> =>
  Object.fromEntries(
    (["face", "country", "food", "animal", "object", "brand"] as Topic[]).map((t) => [t, [...make(t, 20, "easy"), ...make(t, 20, "medium"), ...make(t, 10, "hard"), ...make(t, 10, "easy", "asia")]]),
  );

const RANK = { easy: 0, medium: 1, hard: 2 };

test("the Daily is six Global pictures, one famous face, exactly one Hard, easy to hard", () => {
  for (let day = 1; day <= 60; day++) {
    const six = pickDaily(full(), day);
    assert.equal(six.length, DAILY.pictures);
    assert.equal(new Set(six.map((x) => x.answerId)).size, 6);
    assert.ok(six.every((x) => x.reach === "global"));
    assert.equal(six.filter((x) => x.level === "hard").length, 1);
    assert.ok(six.some((x) => x.topic === "face" && x.level === "easy"));
    for (let i = 1; i < 6; i++) assert.ok(RANK[six[i - 1].level] <= RANK[six[i].level]);
    // At least four other topics, four of them different.
    assert.ok(new Set(six.filter((x) => x.topic !== "face").map((x) => x.topic)).size >= 4);
  }
});

test("the same day gives the same six, and the next day different ones", () => {
  assert.deepEqual(pickDaily(full(), 9), pickDaily(full(), 9));
  const a = new Set(pickDaily(full(), 9).map((x) => x.id));
  assert.ok(pickDaily(full(), 10).some((x) => !a.has(x.id)));
});

test("the famous face doesn't repeat until every Easy face has played", () => {
  // The face slot walks through all 20 Global Easy faces in 20 days.
  const faces = new Set(Array.from({ length: 20 }, (_, d) => pickDaily(full(), d + 1).filter((x) => x.id.startsWith("face-easy-global")).map((x) => x.id)).flat());
  assert.equal(faces.size, 20);
});

test("a topic with no Global Hard gives its hardest Medium for the Hard slot", () => {
  const pools = full();
  for (const t of Object.keys(pools) as Topic[]) pools[t] = pools[t]!.filter((x) => x.level !== "hard");
  const six = pickDaily(pools, 3);
  assert.equal(six.length, 6);
  const hard = six.filter((x) => x.level === "hard");
  assert.equal(hard.length, 1);
  assert.match(hard[0].id, /-medium-global-19$/);
});

test("no topic but Face gives more than one picture", () => {
  for (let day = 1; day <= 60; day++) {
    const six = pickDaily(full(), day);
    const topics = six.filter((x) => x.topic !== "face").map((x) => x.topic);
    assert.equal(new Set(topics).size, topics.length);
  }
});

test("with only faces and countries (photos still downloading), one country and five faces", () => {
  const pools = full();
  const only = { face: pools.face, country: pools.country };
  for (let day = 1; day <= 30; day++) {
    const six = pickDaily(only, day);
    assert.equal(six.length, 6);
    assert.equal(six.filter((x) => x.topic === "country").length, 1);
    assert.equal(six.filter((x) => x.level === "hard").length, 1);
  }
});

test("with only faces in the library, faces fill all six", () => {
  const six = pickDaily({ face: [...make("face", 30, "easy"), ...make("face", 30, "medium"), ...make("face", 5, "hard")] }, 4);
  assert.equal(six.length, 6);
  assert.ok(six.every((x) => x.topic === "face"));
  assert.equal(new Set(six.map((x) => x.answerId)).size, 6);
});

test("an empty library gives an empty Daily", () => {
  assert.deepEqual(pickDaily({}, 1), []);
});

test("Daily #1 is a Tuesday and #4 a Friday", () => {
  assert.equal(weekdayOf(1), 2);
  assert.equal(weekdayOf(4), 5);
  assert.equal(weekdayOf(8), 2);
});

test("letter blanks show the answer's shape", () => {
  assert.equal(answerShape("Son Heung-min (footballer)"), "___ _____-___");
  assert.equal(answerShape("Beyoncé"), "_______");
  assert.equal(answerShape("Coca-Cola"), "____-____");
});

const colours = (f: ReturnType<typeof letterFeedback>) => f.tiles.map((w) => w.map((t) => t.state[0]).join("")).join(" ");

test("letter feedback marks letters in place, elsewhere or absent, Wordle style", () => {
  // Word for word: "Lionel Messy" against "Lionel Messi".
  const f = letterFeedback("Lionel Messy", "Lionel Messi");
  assert.equal(colours(f), "rrrrrr rrrra");
  assert.equal(f.known[6], "m");
  assert.equal(f.known[10], undefined);
  // Repeated letters only count as often as the answer has them.
  assert.equal(colours(letterFeedback("eerie", "tiger")), "cacca");
});

test("a single typed word lines up with the answer word it fits best", () => {
  const f = letterFeedback("Ronaldinho", "Cristiano Ronaldo");
  assert.equal(f.tiles.length, 1);
  // Lines up with "ronaldo", which starts at letter 9.
  assert.equal(f.known[9], "r");
  assert.equal(f.known[14], "d");
  assert.equal(f.known[15], undefined);
  assert.equal(f.known[0], undefined);
});

test("different word counts compare all the letters run together", () => {
  const f = letterFeedback("New York", "Newfoundland");
  assert.equal(f.tiles.length, 2);
  assert.equal(f.tiles[0].length, 3);
  assert.equal(f.known[0], "n");
});

test("focus ratings run from Pin sharp to Lens cap on", () => {
  assert.equal(ratingFor(6).label, "Pin sharp");
  assert.equal(ratingFor(5).label, "Sharp");
  assert.equal(ratingFor(4).label, "Soft focus");
  assert.equal(ratingFor(3).label, "Blurry");
  assert.equal(ratingFor(2).label, "Blurry");
  assert.equal(ratingFor(1).label, "Lens cap on");
  assert.equal(ratingFor(0).label, "Lens cap on");
});

test("share text: number, rating, time and the grid of squares", () => {
  assert.equal(
    shareText(12, ["first", "first", "later", "first", "miss", "first"], 48, "https://example.com/daily"),
    "Pixiq #12 · Sharp · 0:48\n🟩🟩🟨\n🟩⬜🟩\nhttps://example.com/daily",
  );
});

test("only pictures that stand alone play in the Daily", () => {
  const swan = ["Mute swan", "swan", "Cygnus olor"];
  const file = (url: string) => commonsFile(`https://commons.wikimedia.org/wiki/File:${url}`);
  assert.equal(file("Mute_Swan_Emsworth2.JPG"), "Mute Swan Emsworth2");
  assert.equal(file("Cygne_tubercul%C3%A9_DSCF9982.jpg"), "Cygne tuberculé DSCF9982");
  assert.equal(commonsFile(undefined), "");
  // Animals: a grown animal in a photo named after it (any of its names), never a wide scene.
  assert.ok(dailyFit("animal", { kind: "adult", file: file("Mute_Swan_Emsworth2.JPG"), names: swan }));
  assert.ok(dailyFit("animal", { kind: "adult", file: file("Cygnus_olor_in_Lausanne.jpg"), names: swan }));
  assert.ok(!dailyFit("animal", { kind: "adult", file: file("20230304_Leinthalerbr%C3%BCcke_03.jpg"), names: swan }));
  assert.ok(!dailyFit("animal", { kind: "baby", file: "Mute swan cygnets", names: swan }));
  // Whole words only, and disambiguations ignored.
  assert.ok(!fileNames("Beltway at night", ["Belt"]));
  assert.ok(fileNames("Leather belt, brown", ["Belt (clothing)"]));
  // Brands: the logo only. Countries: the flag or the map only.
  assert.ok(dailyFit("brand", { kind: "logo", file: "Haier logo", names: ["Haier"] }));
  assert.ok(!dailyFit("brand", { kind: "product", file: "CES 2012 - Haier (6764015553)", names: ["Haier"] }));
  assert.ok(dailyFit("country", { kind: "flag", file: "", names: ["Morocco"] }));
  assert.ok(!dailyFit("country", { kind: "landmark", file: "Sunshine on mosque Hassan II", names: ["Morocco"] }));
  assert.ok(dailyFit("face", { kind: "photo", file: "", names: ["Greta Thunberg"] }));
});
