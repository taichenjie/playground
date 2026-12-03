import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mulberry32 } from "../../lib/daily.ts";
import { facetsOf } from "../whos-that/library.ts";
import { faceTags } from "./levels.ts";
import type { Facets } from "../../lib/guess/filters.ts";
import type { Category, Face, Region } from "../whos-that/logic.ts";
import {
  EVERYONE,
  MIN_POOL,
  challengeQuery,
  choiceQuery,
  dailyRound,
  describe as describeChoice,
  menuCounts,
  nicheKey,
  optionsFor,
  parseChallenge,
  parseChoice,
  pickOptions,
  pickRound,
  clockFor,
  focusOrigin,
  pacingFor,
  poolFor,
  revealFrame,
  stepAt,
  zoomAt,
  type Choice,
} from "./logic.ts";
import { SETUPS } from "./setups.ts";

const { athlete, celebrity } = SETUPS;

const cats: Category[] = ["athletes", "singers", "actors", "comedians", "creators", "public"];
const regions: Region[] = ["anglo", "anglo", "europe", "latam", "asia", "korea"];
const sports = ["Football", "Football", "Basketball", "Tennis", "Golf"];
/** A face's facets plus its picture's level and region tag, as the server gives them. */
function tagged(face: Face): Facets {
  const t = faceTags(face, () => undefined);
  return { ...facetsOf(face), level: [t.level], reach: [t.reach] };
}
/** 600 made-up faces, half athletes, every region and era. */
const library = Array.from({ length: 600 }, (_, i) => {
  const region = regions[i % regions.length];
  const face = {
    id: `a${String(i).padStart(3, "0")}`,
    category: i % 2 === 0 ? "athletes" : cats[1 + (i % 5)],
    korean: region === "korea",
    region,
    born: 1940 + (i % 70),
    sport: i % 2 === 0 ? sports[(i / 2) % sports.length] : null,
    fame: (i * 37) % 150,
  } as Face;
  return { id: `c${face.id}`, answerId: face.id, facets: tagged(face), rating: -face.fame, fame: face.fame, korean: face.korean };
});
const q = (s: string) => new URLSearchParams(s);
const choose = (facets: Choice["facets"], level: Choice["level"] = "mix", home?: Choice["home"]): Choice => ({ facets, level, count: 10, ...(home ? { home } : {}) });

describe("choices in links", () => {
  it("reads several values per filter, drops unknown filters and values, and writes them back the same way", () => {
    const c = parseChoice(celebrity, q("category=singers,actors,nope&region=korea&level=hard&sport=Football&era=mars"));
    assert.deepEqual(c, choose({ category: ["actors", "singers"], region: ["korea"] }, "hard"));
    assert.equal(choiceQuery(celebrity, c), "category=actors%2Csingers&region=korea&level=hard");
    assert.deepEqual(parseChoice(celebrity, q(choiceQuery(celebrity, c))), c);
    assert.deepEqual(parseChoice(athlete, q("sport=Tennis,Football")).facets, { sport: ["Football", "Tennis"] }, "sports come from the library, any value");
    assert.deepEqual(parseChoice(athlete, q("")), EVERYONE);
  });

  it("names the niche without difficulty, in a fixed order", () => {
    assert.equal(nicheKey(athlete, EVERYONE), "athlete");
    assert.equal(nicheKey(athlete, choose({ sport: ["Tennis", "Football"] }, "hard")), nicheKey(athlete, choose({ sport: ["Football", "Tennis"] })));
    assert.notEqual(nicheKey(athlete, choose({ sport: ["Football"] })), nicheKey(celebrity, choose({})));
  });

  it("describes a choice in words", () => {
    assert.equal(describeChoice(celebrity, choose({ category: ["singers", "actors"], region: ["korea"] }, "easy")), "Singers + Actors · Korea · Easy");
    assert.equal(describeChoice(athlete, EVERYONE), "Everyone");
  });
});

describe("pools", () => {
  it("keeps each section to its own answers", () => {
    assert.ok(poolFor(library, athlete, EVERYONE).every((x) => x.facets.category[0] === "athletes"));
    assert.ok(poolFor(library, celebrity, EVERYONE).every((x) => x.facets.category[0] !== "athletes"));
  });

  it("ORs values within a filter and ANDs filters", () => {
    const pool = poolFor(library, athlete, choose({ sport: ["Tennis", "Golf"], era: ["legends"] }));
    assert.ok(pool.length > 10);
    assert.ok(pool.every((x) => ["Tennis", "Golf"].includes(x.facets.sport[0]) && x.facets.era[0] === "legends"));
  });

  it("keeps Hard pictures out of an unfiltered Mix, and shows them all when Korea is picked", () => {
    const world = poolFor(library, celebrity, EVERYONE);
    assert.ok(world.every((x) => x.fame >= 50));
    assert.ok(world.some((x) => x.korean));
    const korea = poolFor(library, celebrity, choose({ region: ["korea"] }));
    assert.ok(korea.every((x) => x.korean) && korea.some((x) => x.fame < 50));
  });

  it("keeps imported people known only in their niche out of unfiltered play, and shows them once any filter is picked", () => {
    const imported = (id: string, fame: number, team: string) => {
      const face = { id, category: "athletes", korean: false, region: "europe", born: 1995, sport: "Football", fame, niches: ["premier-league"], tags: { team: [team] } } as unknown as Face;
      return { id: `c${id}`, answerId: id, facets: tagged(face), rating: 0, fame, korean: false };
    };
    const lib = [...library, imported("star", 120, "Arsenal F.C."), imported("squad", 12, "Arsenal F.C.")];
    const everyone = poolFor(lib, athlete, EVERYONE).map((x) => x.answerId);
    assert.ok(everyone.includes("star") && !everyone.includes("squad"));
    for (const facets of [{ team: ["Arsenal F.C."] }, { sport: ["Football"] }, { region: ["europe"] }] as Choice["facets"][]) {
      assert.ok(poolFor(lib, athlete, choose(facets)).some((x) => x.answerId === "squad"), JSON.stringify(facets));
    }
  });

  it("plays only the picked level", () => {
    const all = poolFor(library, athlete, choose({ sport: ["Football"] }));
    const levels = (["easy", "medium", "hard"] as const).map((l) => poolFor(library, athlete, choose({ sport: ["Football"] }, l)));
    assert.equal(levels.reduce((n, p) => n + p.length, 0), all.length);
    (["easy", "medium", "hard"] as const).forEach((l, i) => assert.ok(levels[i].length > 0 && levels[i].every((x) => x.facets.level[0] === l)));
    assert.ok(levels[0].every((x) => x.fame >= 100));
  });

  it("leans an unfiltered round to global pictures plus the player's own region", () => {
    const away = poolFor(library, celebrity, choose({}, "hard"));
    assert.ok(away.every((x) => x.facets.reach[0] === "global"));
    const home = poolFor(library, celebrity, choose({}, "hard", "asia"));
    assert.ok(home.some((x) => x.facets.reach[0] === "asia"));
    assert.ok(home.every((x) => ["global", "asia"].includes(x.facets.reach[0])));
    // A filter opens every region.
    assert.ok(poolFor(library, celebrity, choose({ category: ["singers"] }, "hard")).some((x) => x.facets.reach[0] !== "global"));
    // The home region comes from the link, never goes back into one, and isn't a filter.
    const c = parseChoice(celebrity, q("home=asia&level=hard"));
    assert.equal(c.home, "asia");
    assert.equal(choiceQuery(celebrity, c), "level=hard");
    assert.equal(parseChoice(celebrity, q("home=global")).home, undefined);
  });

  it("skips a narrowing that would leave too little to play", () => {
    const few = library.filter((x) => x.facets.category[0] === "creators").slice(0, 40);
    // Fewer than MIN_POOL of these are Easy or Medium, so Mix keeps the Hard ones too.
    assert.ok(few.filter((x) => x.facets.level[0] !== "hard").length < MIN_POOL);
    const pool = poolFor(few, SETUPS.youtuber, EVERYONE);
    assert.ok(pool.length >= MIN_POOL && pool.some((x) => x.facets.level[0] === "hard"));
  });

  it("counts each choice holding the other filters, so the menu can show sizes", () => {
    const c = menuCounts(library, athlete, choose({ sport: ["Football"], region: ["europe"] }));
    assert.equal(c.facets.sport.Football, c.pool);
    assert.equal(c.facets.sport.Tennis, poolFor(library, athlete, choose({ sport: ["Tennis"], region: ["europe"] })).length);
    assert.equal(c.facets.region.korea ?? 0, poolFor(library, athlete, choose({ sport: ["Football"], region: ["korea"] })).length);
    assert.deepEqual(
      optionsFor(athlete, "sport", c.facets.sport).map((o) => o.id),
      ["Football", "Basketball", "Golf", "Tennis"],
      "library values, biggest first",
    );
  });
});

describe("rounds", () => {
  it("gives ten different answers spread out by the section's caps", () => {
    for (let seed = 1; seed < 30; seed++) {
      const round = pickRound(poolFor(library, celebrity, EVERYONE), celebrity, EVERYONE, mulberry32(seed));
      assert.equal(round.length, 10);
      assert.equal(new Set(round.map((x) => x.answerId)).size, 10);
      for (const c of cats) assert.ok(round.filter((x) => x.facets.category[0] === c).length <= 3);
      for (const r of regions) assert.ok(round.filter((x) => x.facets.region[0] === r).length <= 4);
    }
  });

  it("lifts a cap the player filtered themselves", () => {
    const c = choose({ sport: ["Football"] });
    const round = pickRound(poolFor(library, athlete, c), athlete, c, mulberry32(1));
    assert.equal(round.length, 10, "all ten can be footballers");
  });

  it("relaxes caps when the pool can't fill the round", () => {
    const c = choose({ region: ["korea"], sport: ["Golf"] });
    const pool = poolFor(library, athlete, c);
    assert.equal(pickRound(pool, athlete, c, mulberry32(1)).length, Math.min(10, pool.length));
  });

  it("gives each section its own Daily Ten, the same for everyone on a day", () => {
    assert.deepEqual(dailyRound(library, athlete, 5), dailyRound([...library].reverse(), athlete, 5));
    assert.notDeepEqual(dailyRound(library, athlete, 5), dailyRound(library, athlete, 6));
    assert.ok(dailyRound(library, celebrity, 5).every((x) => x.facets.category[0] !== "athletes"));
  });

  it("avoids recently seen clues while the pool allows", () => {
    const c = choose({ sport: ["Basketball"] });
    const pool = poolFor(library, athlete, c);
    const seen = new Set(pool.slice(0, pool.length - 10).map((x) => x.id));
    assert.ok(pickRound(pool, athlete, c, mulberry32(3), seen).every((x) => !seen.has(x.id)));
  });
});

describe("challenge links", () => {
  it("carry the filters, the exact clues and the score to beat", () => {
    const c = choose({ sport: ["Football"] }, "hard");
    const link = q(challengeQuery(athlete, c, { ids: ["4494d37b3d06-1c7422b4", "abc_1"], score: 1840 }));
    assert.deepEqual(parseChoice(athlete, link), c);
    assert.deepEqual(parseChallenge(link), { ids: ["4494d37b3d06-1c7422b4", "abc_1"], score: 1840, answer: "typed" });
  });

  it("carry the host's answer mode, typed unless it says pick", () => {
    const link = q(challengeQuery(athlete, EVERYONE, { ids: ["a1"], score: null, answer: "pick" }));
    assert.equal(link.get("ans"), "pick");
    assert.equal(parseChallenge(link)?.answer, "pick");
    assert.equal(parseChallenge(q("vs=a1&ans=junk"))?.answer, "typed");
  });

  it("ignore junk ids and scores", () => {
    assert.equal(parseChallenge(q("sport=Football")), null);
    assert.deepEqual(parseChallenge(q("vs=ok1.<script>.ok1.ok2&beat=-5")), { ids: ["ok1", "ok2"], score: null, answer: "typed" });
    assert.equal(parseChallenge(q(`vs=${Array.from({ length: 30 }, (_, i) => `id${i}`).join(".")}`))!.ids.length, 20);
  });
});

describe("pick-from-four answers", () => {
  const cand = (answerId: string, name: string, tag: string, rating: number, gender?: string) => ({ answerId, name, tag, rating, gender, level: "easy" });
  const answer = cand("a", "Lionel Messi (footballer)", "Football", 1500, "male");
  const others = [
    cand("b", "Cristiano Ronaldo", "Football", 1520, "male"),
    cand("c", "Neymar", "Football", 1480, "male"),
    cand("d", "Kylian Mbappé", "Football", 1550, "male"),
    cand("e", "Alex Morgan", "Football", 1500, "female"),
    cand("f", "Serena Williams", "Tennis", 1500, "female"),
    cand("g", "Neymar (footballer)", "Football", 1490, "male"),
  ];

  it("gives four different names, one of them the answer without its note", () => {
    const opts = pickOptions(answer, others, "clue1");
    assert.equal(opts.length, 4);
    assert.equal(new Set(opts).size, 4);
    assert.ok(opts.includes("Lionel Messi"));
  });

  it("picks lookalike decoys first: same gender and tag", () => {
    for (const seed of ["clue1", "clue2", "clue3"]) {
      assert.deepEqual([...pickOptions(answer, others, seed)].sort(), ["Cristiano Ronaldo", "Kylian Mbappé", "Lionel Messi", "Neymar"]);
    }
  });

  it("never mixes genders while enough of the answer's remain", () => {
    const women = [cand("w1", "Alex Morgan", "Football", 1500, "female"), cand("w2", "Megan Rapinoe", "Football", 1500, "female"), cand("w3", "Sam Kerr", "Football", 1500, "female")];
    const men = [cand("m1", "Roger Federer", "Tennis", 2400, "male"), cand("m2", "Usain Bolt", "Athletics", 2400, "male"), cand("m3", "LeBron James", "Basketball", 2400, "male")];
    assert.deepEqual([...pickOptions(answer, [...women, ...men], "x")].sort(), ["LeBron James", "Lionel Messi", "Roger Federer", "Usain Bolt"]);
  });

  it("is the same for the same clue every time, so a challenge matches", () => {
    assert.deepEqual(pickOptions(answer, others, "clue1"), pickOptions(answer, [...others].reverse(), "clue1"));
  });

  it("gives fewer names when the section has too few", () => {
    assert.deepEqual(pickOptions(answer, [], "x"), ["Lionel Messi"]);
  });
});

describe("revealing a photo", () => {
  it("sharpens without zooming, shows at once, or flashes", () => {
    assert.deepEqual(revealFrame("instant", 0, 15), { blur: 0, zoom: 1, visible: true });
    assert.equal(revealFrame("blur", 0, 15).zoom, 1);
    assert.ok(revealFrame("blur", 0, 15).blur > revealFrame("blur", 3, 15).blur);
    assert.equal(revealFrame("blur", 6, 15).blur, 0);
    assert.ok(revealFrame("blur-zoom", 0, 15).zoom > 1);
    assert.equal(revealFrame("flash", 0.2, 15).visible, false);
    assert.equal(revealFrame("flash", 0.7, 15).visible, true);
    assert.equal(revealFrame("flash", 1.2, 15).visible, false);
    assert.equal(revealFrame("flash", 14, 15).visible, true);
  });

  it("zooms out smoothly from a detail to the whole photo", () => {
    const z = { from: 5, seconds: 6 };
    assert.equal(zoomAt(z, 0), 5);
    assert.ok(Math.abs(zoomAt(z, 3) - Math.sqrt(5)) < 1e-9);
    assert.equal(zoomAt(z, 6), 1);
    assert.equal(zoomAt(z, 14), 1);
    assert.deepEqual(revealFrame("zoom", 0, 15, z), { blur: 0, zoom: 5, visible: true });
    assert.equal(revealFrame("zoom", 0, 15).zoom, 1);
  });

  it("zooms out in steps, the last being the whole photo", () => {
    const z = { from: 8, seconds: 24, steps: 4 };
    assert.equal(zoomAt(z, 0), 8);
    assert.equal(zoomAt(z, 5.9), 8);
    assert.ok(Math.abs(zoomAt(z, 6) - 4) < 1e-9);
    assert.ok(Math.abs(zoomAt(z, 12) - 2) < 1e-9);
    assert.equal(zoomAt(z, 18), 1);
    assert.equal(zoomAt(z, 30), 1);
  });

  it("starts the zoom at the photo's focus point", () => {
    assert.equal(focusOrigin([0.25, 0.6]), "25.0% 60.0%");
    assert.equal(focusOrigin(), "50% 50%");
  });

  it("scores a stepped zoom by step and a smooth one by speed", () => {
    const clue = { ...celebrity.clue, reveal: "zoom" as const };
    const stepped = { ...celebrity, clue: { ...clue, zoom: { from: 8, seconds: 24, steps: 4 } } };
    const smooth = { ...celebrity, clue: { ...clue, zoom: { from: 5, seconds: 6 } } };
    assert.deepEqual(pacingFor(stepped), { steps: 4, stepSeconds: 6 });
    assert.equal(clockFor(stepped), 24);
    assert.equal(stepAt(pacingFor(stepped)!, 13), 3);
    assert.equal(pacingFor(smooth), null);
    assert.equal(clockFor(smooth), 15);
    assert.equal(pacingFor(celebrity), null);
  });
});

describe("round length", () => {
  it("reads 5, 10 or 20 from a link, defaulting to the Daily Ten's 10", () => {
    assert.equal(parseChoice(athlete, new URLSearchParams("n=5")).count, 5);
    assert.equal(parseChoice(athlete, new URLSearchParams("n=20")).count, 20);
    assert.equal(parseChoice(athlete, new URLSearchParams("n=7")).count, 10);
    assert.equal(choiceQuery(athlete, parseChoice(athlete, new URLSearchParams("n=20&sport=Tennis"))), "sport=Tennis&n=20");
    assert.equal(choiceQuery(athlete, parseChoice(athlete, new URLSearchParams("n=10"))), "");
  });
  it("draws that many, and challenge links carry up to 20", () => {
    const pool = poolFor(library, athlete, EVERYONE);
    assert.equal(pickRound(pool, athlete, EVERYONE, mulberry32(1), new Set(), 20).length, 20);
    const ids = Array.from({ length: 20 }, (_, i) => `a${i}`);
    assert.equal(parseChallenge(new URLSearchParams(`vs=${ids.join(".")}`))?.ids.length, 20);
  });
});

describe("themed picker", async () => {
  const { searchOptions, quickPicksFor, themeOf } = await import("./logic.ts");
  const { SETUPS } = await import("./setups.ts");
  const themed = {
    ...SETUPS.country,
    facets: [
      {
        id: "category",
        label: "Category",
        anyLabel: "All",
        options: [
          { id: "kitchen", label: "Kitchen & cooking" },
          { id: "tools", label: "Tools", note: "Car, garden and workshop" },
          { id: "pets", label: "Pets" },
        ],
      },
    ],
    themes: [
      { id: "home", label: "Home", icon: "🏠", facet: "category", values: ["kitchen", "pets"] },
      { id: "work", label: "Work", icon: "🔧", facet: "category", values: ["tools"] },
    ],
    quickPicks: ["a", "b", "c", "d", "e", "f"].map((l) => ({ label: l, query: `category=${l}` })),
  };

  it("finds options by the start of a word in their label, note or theme", () => {
    assert.deepEqual(searchOptions(themed, "kit").map((o) => o.id), ["kitchen"]);
    assert.deepEqual(searchOptions(themed, "COOK").map((o) => o.id), ["kitchen"]);
    assert.deepEqual(searchOptions(themed, "garden").map((o) => o.id), ["tools"]);
    assert.deepEqual(searchOptions(themed, "home").map((o) => o.id).sort(), ["kitchen", "pets"]);
    assert.deepEqual(searchOptions(themed, "zebra"), []);
    assert.deepEqual(searchOptions(themed, "  "), []);
  });

  it("ranks label matches above theme matches", () => {
    const withHomePets = { ...themed, themes: [{ id: "x", label: "Pets corner", icon: "", facet: "category", values: ["kitchen"] }] };
    assert.equal(searchOptions(withHomePets, "pets")[0].id, "pets");
  });

  it("rotates quick picks by day and wraps around", () => {
    assert.deepEqual(quickPicksFor(themed, 0).map((p) => p.label), ["a", "b", "c", "d"]);
    assert.deepEqual(quickPicksFor(themed, 1).map((p) => p.label), ["e", "f", "a", "b"]);
    assert.deepEqual(quickPicksFor(themed, 0, 4, 4).map((p) => p.label), ["e", "f", "a", "b"]);
    assert.equal(quickPicksFor({ ...themed, quickPicks: undefined }, 3).length, 0);
  });

  it("knows which theme a value is in", () => {
    assert.equal(themeOf(themed, "category", "tools")?.id, "work");
    assert.equal(themeOf(themed, "category", "nope"), undefined);
  });
});
