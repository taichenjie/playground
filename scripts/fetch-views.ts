/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped MediaWiki API responses */
/*
 * Fetches how often each Guess answer's English Wikipedia article is read:
 * the average daily page views over the last 60 days. That measures who is
 * famous right now, where the number of language Wikipedias (fame) overrates
 * historical figures. Faces take their level from it (see faceTags in
 * src/features/guess/levels.ts); the other topics' numbers are fetched too
 * and reported, ready for when their levels switch.
 *
 *   npm run views                  every topic
 *   npm run views -- faces         only some topics (faces, animals, foods, brands)
 *
 * Writes src/features/guess/views.json ({ qid: daily views }), which is
 * committed. About one request per 50 answers; a few minutes in all. Run it
 * on the laptop (Wikipedia rate-limits cloud machines), then commit the file.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chunks, entities, getJSON, sleep } from "./lib/wikimedia.ts";
import { faceTags } from "../src/features/guess/levels.ts";

const ROOT = process.cwd();
const OUT = join(ROOT, "src", "features", "guess", "views.json");
const read = (p: string): any[] => JSON.parse(readFileSync(join(ROOT, p), "utf8"));

/** Each topic's lists of answers. Faces also read the import list, since faces.json on the laptop holds the imported people too. */
const TOPICS: Record<string, string[]> = {
  faces: ["src/features/whos-that/faces.json", "scripts/people-import.json"],
  animals: ["src/features/animal/animals.json"],
  foods: ["src/features/food/foods.json"],
  brands: ["src/features/brand/brands.json"],
};

/** Average daily views over the days Wikipedia reports (up to 60), rounded. */
const averageViews = (days: Record<string, number | null> | undefined) => {
  const counts = Object.values(days ?? {}).filter((n): n is number => typeof n === "number");
  return counts.length ? Math.round(counts.reduce((a, b) => a + b, 0) / counts.length) : 0;
};

/** Page views for up to 50 English Wikipedia titles per request, following continuations. */
async function viewsFor(titles: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const batch of chunks(titles, 50)) {
    let cont: Record<string, string> = {};
    for (;;) {
      const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", prop: "pageviews", pvipdays: "60", redirects: "1", titles: batch.join("|"), ...cont });
      const data = await getJSON(`https://en.wikipedia.org/w/api.php?${q}`);
      // A redirected title is reported under its target: map it back.
      const from = new Map<string, string>([...(data.query?.normalized ?? []), ...(data.query?.redirects ?? [])].map((r: any) => [r.to, r.from]));
      for (const p of data.query?.pages ?? []) {
        if (!p.pageviews) continue;
        let title = p.title;
        while (from.has(title) && !batch.includes(title)) title = from.get(title)!;
        out.set(title, averageViews(p.pageviews));
      }
      if (!data.continue) break;
      cont = data.continue;
      await sleep(300);
    }
    await sleep(300);
  }
  return out;
}

async function main() {
  const only = process.argv.slice(2).filter((a) => a in TOPICS);
  const views: Record<string, number> = (() => {
    try {
      return JSON.parse(readFileSync(OUT, "utf8"));
    } catch {
      return {};
    }
  })();
  for (const [topic, files] of Object.entries(TOPICS)) {
    if (only.length && !only.includes(topic)) continue;
    const qids = [...new Set(files.flatMap(read).map((x) => x.qid).filter((q): q is string => /^Q\d+$/.test(String(q))))];
    console.log(`${topic}: ${qids.length} answers, looking up their English Wikipedia articles…`);
    const ents = await entities(qids, "sitelinks", "en", "enwiki");
    const titleOf = new Map<string, string>();
    for (const [qid, e] of ents) if (e.sitelinks?.enwiki?.title) titleOf.set(qid, e.sitelinks.enwiki.title);
    console.log(`  ${titleOf.size} have an article; fetching 60 days of views…`);
    const byTitle = await viewsFor([...new Set(titleOf.values())]);
    for (const qid of qids) views[qid] = byTitle.get(titleOf.get(qid) ?? "") ?? 0;
    const sorted = qids.map((q) => views[q]).sort((a, b) => b - a);
    const at = (i: number) => sorted[Math.min(sorted.length - 1, i)] ?? 0;
    console.log(`  daily views: top ${at(0)}, 100th ${at(99)}, 300th ${at(299)}, 1000th ${at(999)}, median ${at(sorted.length >> 1)}`);
    if (topic === "faces") {
      const people = new Map(files.flatMap(read).map((x) => [x.qid, x]));
      const levels = [...people.values()].map((p) => faceTags(p, () => undefined, views[p.qid]).level);
      const n = (l: string) => levels.filter((x) => x === l).length;
      console.log(`  → ${n("easy")} Easy, ${n("medium")} Medium, ${n("hard")} Hard (cut points in src/features/guess/levels.ts)`);
    }
  }
  const out = Object.fromEntries(Object.entries(views).sort(([a], [b]) => Number(a.slice(1)) - Number(b.slice(1))));
  writeFileSync(OUT, `${JSON.stringify(out)}\n`);
  console.log(`Saved ${Object.keys(out).length} answers' views to src/features/guess/views.json. Commit it.`);
}

await main();
