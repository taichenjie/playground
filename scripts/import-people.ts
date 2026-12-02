/*
 * Phase B people import: runs the niches in scripts/people-niches.ts on the
 * Wikidata Query Service and writes the people found to
 * scripts/people-import.json (Wikidata id, name, category, fame, niches).
 * No photos are fetched here: `npm run faces` does that next, with the
 * licence checks, and `npm run photos:check` then decides what plays.
 *
 * Only people with a portrait photo on Wikidata, a known birth date and at
 * least 18 years of age are kept; adult-film performers are always left out.
 *
 *   npm run people:import                     every niche
 *   npm run people:import -- --only nba,tennis only these niches (others keep their last results)
 *   npm run people:import -- --trim           apply lowered limits to the saved results, no queries
 *   npm run people:import -- --fresh          rerun every niche (a plain run resumes where the last one stopped)
 *
 * The query service allows few requests, sometimes one a minute during
 * outages; the script waits as long as it's told to. Expect 5 to 40 minutes.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { EXCLUDED_JOBS, IMPORT_FILE, NICHES, type Imported, type Niche } from "./people-niches.ts";
import { nicheQuery } from "./lib/niche-query.ts";
import { entities, sleep, sparql } from "./lib/wikimedia.ts";


const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const only = arg("--only")?.split(",");
const fresh = process.argv.includes("--fresh");
/** Apply lowered limits to the saved results without querying Wikidata again. */
const trim = process.argv.includes("--trim");

/** Checks every id in the niches against Wikidata's label, so a typo can't pull the wrong people. */
async function checkIds(niches: Niche[]) {
  const refs = new Map<string, string>();
  for (const n of niches) for (const r of [n.of, ...(n.countries ?? []), ...(n.notJobs ?? [])]) refs.set(r.qid, r.label);
  for (const r of EXCLUDED_JOBS) refs.set(r.qid, r.label);
  const found = await entities([...refs.keys()], "labels|sitelinks", "en");
  // A few items lack an English label but have an English Wikipedia article with the same name.
  const names = (qid: string) => [found.get(qid)?.labels?.en?.value, found.get(qid)?.sitelinks?.enwiki?.title].filter(Boolean).map((s) => s.toLowerCase());
  const wrong = [...refs].filter(([qid, label]) => !names(qid).includes(label.toLowerCase()));
  if (wrong.length) {
    console.error("These ids don't match their labels on Wikidata:");
    for (const [qid, label] of wrong) console.error(`  ${qid}: expected "${label}", Wikidata says "${found.get(qid)?.labels?.en?.value ?? "(missing)"}"`);
    process.exit(1);
  }
}

/** One entry per person: the first niche (in NICHES order) decides the category. Written after every niche, so a stopped run loses nothing. */
function save(results: Map<string, Imported[]>): Imported[] {
  const byQid = new Map<string, Imported>();
  for (const n of NICHES) {
    for (const p of results.get(n.id) ?? []) {
      const had = byQid.get(p.qid);
      if (!had) byQid.set(p.qid, { ...p, niches: [n.id] });
      else if (!had.niches.includes(n.id)) had.niches.push(n.id);
    }
  }
  const all = [...byQid.values()].sort((a, b) => a.category.localeCompare(b.category) || b.fame - a.fame || a.qid.localeCompare(b.qid));
  writeFileSync(IMPORT_FILE, all.length ? `${all.map((p, i) => (i ? " " : "[") + JSON.stringify(p)).join(",\n")}\n]\n` : "[]\n");
  return all;
}

async function main() {
  const previous: Imported[] = existsSync(IMPORT_FILE) ? JSON.parse(readFileSync(IMPORT_FILE, "utf8")) : [];
  const results = new Map<string, Imported[]>();
  for (const n of NICHES) results.set(n.id, previous.filter((p) => p.niches.includes(n.id)));

  if (trim) {
    // Each niche keeps its best-known `limit` people, as if it had just been queried.
    for (const n of NICHES) results.set(n.id, [...results.get(n.id)!].sort((a, b) => b.fame - a.fame || a.qid.localeCompare(b.qid)).slice(0, n.limit));
    const all = save(results);
    console.log(`Trimmed ${previous.length} people to ${all.length} with the current limits.`);
    return;
  }

  // Without --only, a run picks up where the last one stopped (niches with results are kept); --fresh reruns everything.
  const niches = only ? NICHES.filter((n) => only.includes(n.id)) : NICHES.filter((n) => fresh || !results.get(n.id)?.length);
  if (only && niches.length !== only.length) throw new Error(`unknown niche in --only (have: ${NICHES.map((n) => n.id).join(", ")})`);
  if (niches.length < NICHES.length && !only) console.log(`${NICHES.length - niches.length} niches already imported (rerun them with --fresh or --only).`);
  console.log(`Checking ${niches.length} niches' Wikidata ids…`);
  await checkIds(niches);

  for (const [i, n] of niches.entries()) {
    console.log(`[${i + 1}/${niches.length}] ${n.id}…`);
    const rows = await sparql(nicheQuery(n));
    const people = rows
      .filter((r) => /^Q\d+$/.test(r.p) && r.name)
      .map((r) => ({ qid: r.p, name: r.name, category: n.category, fame: Number(r.fame), niches: [n.id], ...(n.sport ? { sport: n.sport } : {}) }));
    results.set(n.id, people);
    save(results);
    const fames = people.map((p) => p.fame);
    const line = `${n.id}: ${people.length}${people.length >= n.limit ? " (hit the limit)" : ""}, fame ${fames.at(-1) ?? "-"}–${fames[0] ?? "-"}`;
    console.log(`  ${line}`);
    await sleep(5000);
  }

  const all = save(results);

  const per = new Map<string, number>();
  for (const p of all) per.set(p.category, (per.get(p.category) ?? 0) + 1);
  console.log(`\n${all.length} people written to ${IMPORT_FILE}: ${[...per].map(([c, n]) => `${c} ${n}`).join(", ")}`);
  console.log("Next: npm run faces (photos and licences), then npm run photos:check.");
}

await main();
