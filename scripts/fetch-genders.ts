/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped Wikidata responses */
/*
 * Fetches each person's gender from Wikidata (P21), so a pick-from-four
 * round can offer wrong names of the same gender as the answer even where
 * faces.json has no tags yet.
 *
 *   npm run genders
 *
 * Writes src/features/guess/genders.json ({ qid: "men" | "women" }), which
 * is committed. Reads faces.json and the import list; about one request per
 * 50 people.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chunks, entities, itemIds, sleep } from "./lib/wikimedia.ts";
import { genderTag } from "../src/features/whos-that/tags.ts";

const ROOT = process.cwd();
const OUT = join(ROOT, "src", "features", "guess", "genders.json");
const read = (p: string): any[] => JSON.parse(readFileSync(join(ROOT, p), "utf8"));

const qids = [...new Set([...read("src/features/whos-that/faces.json"), ...read("scripts/people-import.json")].map((p) => p.qid as string).filter(Boolean))].sort();
const out: Record<string, string> = {};
let done = 0;
for (const batch of chunks(qids, 50)) {
  const found = await entities(batch, "claims");
  for (const [qid, e] of found) {
    const g = genderTag(itemIds(e?.claims?.P21));
    if (g) out[qid] = g;
  }
  done += batch.length;
  process.stdout.write(`\r${done}/${qids.length}`);
  await sleep(200);
}
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(OUT, JSON.stringify(sorted, null, 0) + "\n");
console.log(`\n${Object.keys(out).length} of ${qids.length} people have a gender → ${OUT}`);
