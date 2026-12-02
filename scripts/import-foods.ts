/*
 * Guess the Food library import: runs the sources in scripts/food-catalog.ts
 * on the Wikidata Query Service and writes what it finds to
 * src/features/food/foods.json: each food's Wikidata id, English name, the other
 * names players may type, its category, cuisine tags, fame and its Wikidata
 * picture and Commons category (where `npm run foods` looks for photos).
 *
 * No photos are fetched here; `npm run foods` does that next, with licence
 * and photo checks.
 *
 *   npm run foods:import                        every category
 *   npm run foods:import -- --only noodles,tea  only these (others keep their last results)
 *   npm run foods:import -- --fresh             rerun every category (a plain run resumes)
 *   npm run foods:import -- --details           only refresh names, cuisines and pictures
 *
 * The query service sometimes allows one query a minute; the script waits as
 * long as it's told to. Expect 10 to 60 minutes.
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped Wikidata responses */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { FOOD_CATEGORIES } from "../src/features/food/categories.ts";
import type { ImportedFood } from "../src/features/food/library.ts";
import { answerName, cleanAliases, cuisinesFor, goodAnswer } from "../src/features/food/logic.ts";
import { EXCLUDED_KINDS, IMPORT_FILE, NAME_LANGUAGES, SOURCES, type Source } from "./food-catalog.ts";

const UA = "PlaygroundFoodBuilder/0.1 (offline build script)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const only = arg("--only")?.split(",");
const fresh = process.argv.includes("--fresh");
const detailsOnly = process.argv.includes("--details");
/** Raw search results per category (git-ignored). */
const SEARCH_CACHE = "data/food-search.json";

/** Runs a query, waiting out rate limits and outages. Entity URIs come back as bare Q-ids. */
async function sparql(query: string): Promise<Record<string, string>[]> {
  for (let attempt = 0; attempt < 12; attempt++) {
    let res: Response;
    try {
      res = await fetch("https://query.wikidata.org/sparql", {
        method: "POST",
        body: new URLSearchParams({ query }),
        headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
      });
    } catch (e) {
      console.log(`  network error (${(e as Error).message}), waiting 30s…`);
      await sleep(30_000);
      continue;
    }
    const text = await res.text();
    if (res.ok && text.startsWith("{")) {
      const data = JSON.parse(text);
      // Most of the time the service takes more; during outages it allows one query a minute.
      await sleep(2_000);
      return data.results.bindings.map((b: any) =>
        Object.fromEntries(Object.entries<any>(b).map(([k, v]) => [k, String(v.value).replace("http://www.wikidata.org/entity/", "")])),
      );
    }
    const wait = Number(res.headers.get("retry-after")) * 1000 || (res.status === 429 ? 61_000 : 30_000 * (attempt + 1));
    console.log(`  query service busy (${res.status}${/timeout/i.test(text) ? ", timed out" : ""}), waiting ${Math.round(wait / 1000)}s…`);
    if (/TimeoutException/.test(text)) throw new Error("query timed out: lower the source's limit or raise its minFame");
    await sleep(wait);
  }
  throw new Error("query service unavailable");
}

const values = (ids: string[]) => ids.map((q) => `wd:${q}`).join(" ");

/** Checks every id against its English label, so a typo can't pull the wrong things in. */
async function checkIds() {
  const refs = new Map<string, string>();
  for (const s of SOURCES) for (const r of s.roots) refs.set(r.qid, r.label);
  for (const r of EXCLUDED_KINDS) refs.set(r.qid, r.label);
  const rows = await sparql(`SELECT ?x ?l WHERE { VALUES ?x { ${values([...refs.keys()])} } ?x rdfs:label ?l FILTER(LANG(?l) = "en") }`);
  const found = new Map(rows.map((r) => [r.x, r.l.toLowerCase()]));
  const wrong = [...refs].filter(([qid, label]) => found.get(qid) !== label.toLowerCase());
  if (wrong.length) {
    console.error("These ids don't match their labels on Wikidata:");
    for (const [qid, label] of wrong) console.error(`  ${qid}: expected "${label}", Wikidata says "${found.get(qid) ?? "(missing)"}"`);
    process.exit(1);
  }
}

type Found = { qid: string; name: string; fame: number; category: string };

/**
 * One category's foods: kinds or subclasses of its roots, with a picture and
 * an English name, best known first. In small steps the query service can
 * answer even when it's busy: the roots' subclasses first, then what hangs
 * off them, 150 classes at a time, then names and exclusions.
 */
async function search(s: Source): Promise<Found[]> {
  if (!s.roots.length) return [];
  const classes = (await sparql(`SELECT DISTINCT ?cls WHERE { VALUES ?root { ${values(s.roots.map((r) => r.qid))} } ?cls wdt:P279* ?root }`)).map((r) => r.cls);
  const fame = new Map<string, number>();
  for (const batch of chunks(classes, 150)) {
    const rows = await sparql(`SELECT DISTINCT ?x ?links WHERE {
  VALUES ?cls { ${values(batch)} }
  ?x wdt:P31|wdt:P279 ?cls .
  ?x wikibase:sitelinks ?links . FILTER(?links >= ${s.minFame})
  ?x wdt:P18 [] .
}`);
    for (const r of rows) if (/^Q\d+$/.test(r.x)) fame.set(r.x, Number(r.links));
  }
  const best = [...fame].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, s.limit * 2);
  const out: Found[] = [];
  for (const batch of chunks(best, 200)) {
    const rows = await sparql(`SELECT ?x ?name WHERE {
  VALUES ?x { ${values(batch.map(([q]) => q))} }
  ?x rdfs:label ?name . FILTER(LANG(?name) = "en")
  FILTER NOT EXISTS { ?x wdt:P31 ?bad . VALUES ?bad { ${values(EXCLUDED_KINDS.map((r) => r.qid))} } }
  FILTER NOT EXISTS { ?x wdt:P176 [] }
  FILTER NOT EXISTS { ?x wdt:P1716 [] }
}`);
    const names = new Map(rows.map((r) => [r.x, r.name]));
    for (const [qid, links] of batch) {
      const name = names.get(qid);
      if (name && !/^Q\d+$/.test(name)) out.push({ qid, name, fame: links, category: s.category });
    }
  }
  return out;
}

/** Words that make a name a whole class of things or a cuisine rather than one food ("Chinese noodles", "Korean cuisine"). */
const TOO_BROAD = /\b(cuisine|dishes|foods?|products?|list of|types? of|varieties|cultivars?|beverages|drinks)\b/i;

/** The first category (in SOURCES order; catch-alls last, "Other dishes" very last) wins; each keeps its best-known `limit`. Roots themselves are left out. */
function merge(results: Map<string, Found[]>): Found[] {
  const roots = new Set(SOURCES.flatMap((s) => s.roots.map((r) => r.qid)));
  const taken = new Set<string>();
  const out: Found[] = [];
  for (const s of [...SOURCES.filter((x) => !x.fallback), ...SOURCES.filter((x) => x.fallback).reverse()]) {
    const mine = (results.get(s.category) ?? []).filter((f) => !roots.has(f.qid) && !taken.has(f.qid) && !TOO_BROAD.test(f.name)).slice(0, s.limit);
    for (const f of mine) taken.add(f.qid);
    out.push(...mine);
  }
  return out;
}

type Details = { origins: Set<string>; continents: Map<string, Set<string>>; images: string[]; commons: string | null; names: Set<string>; taxon: boolean; english: string[] };

/** Origins (P495, and the country of a P2012 cuisine), their continents, pictures and the Commons category, 200 foods per query. */
async function details(qids: string[]): Promise<Map<string, Details>> {
  const out = new Map<string, Details>();
  for (const q of qids) out.set(q, { origins: new Set(), continents: new Map(), images: [], commons: null, names: new Set(), taxon: false, english: [] });
  for (const [i, batch] of chunks(qids, 200).entries()) {
    console.log(`  details ${i + 1}/${Math.ceil(qids.length / 200)}…`);
    const rows = await sparql(`SELECT ?x ?o ?cont WHERE {
  VALUES ?x { ${values(batch)} }
  { ?x wdt:P495 ?o } UNION { ?x wdt:P2012 ?cu . ?cu wdt:P17 ?o }
  OPTIONAL { ?o wdt:P30 ?cont }
}`);
    for (const r of rows) {
      const d = out.get(r.x)!;
      d.origins.add(r.o);
      if (!d.continents.has(r.o)) d.continents.set(r.o, new Set());
      if (r.cont) d.continents.get(r.o)!.add(r.cont);
    }
    const media = await sparql(`SELECT ?x ?img ?cat WHERE {
  VALUES ?x { ${values(batch)} }
  { ?x wdt:P18 ?img } UNION { ?x wdt:P373 ?cat }
}`);
    for (const r of media) {
      const d = out.get(r.x)!;
      if (r.img) d.images.push(decodeURIComponent(r.img.replace(/^.*Special:FilePath\//, "")).replace(/_/g, " "));
      if (r.cat) d.commons = r.cat;
    }
    const names = await sparql(`SELECT ?x ?n WHERE {
  VALUES ?x { ${values(batch)} }
  { ?x skos:altLabel ?n . FILTER(LANG(?n) = "en") }
  UNION { ?x rdfs:label ?n . FILTER(LANG(?n) IN (${NAME_LANGUAGES.map((l) => `"${l}"`).join(", ")})) }
}`);
    for (const r of names) out.get(r.x)!.names.add(r.n);
    // Plants and animals listed under their scientific name, with their English aliases (their common names).
    const taxa = await sparql(`SELECT ?x ?a WHERE {
  VALUES ?x { ${values(batch)} }
  ?x wdt:P225 [] .
  OPTIONAL { ?x skos:altLabel ?a . FILTER(LANG(?a) = "en") }
}`);
    for (const r of taxa) {
      const d = out.get(r.x)!;
      d.taxon = true;
      if (r.a) d.english.push(r.a);
    }
  }
  return out;
}

function save(foods: ImportedFood[]) {
  const order = new Map(FOOD_CATEGORIES.map((c, i) => [c.id, i]));
  foods.sort((a, b) => order.get(a.category)! - order.get(b.category)! || b.fame - a.fame || a.qid.localeCompare(b.qid));
  writeFileSync(IMPORT_FILE, foods.length ? `${foods.map((f, i) => (i ? " " : "[") + JSON.stringify(f)).join(",\n")}\n]\n` : "[]\n");
}

async function main() {
  // Each category's raw results, kept between runs so a stopped run loses nothing.
  const cached: Record<string, Found[]> = existsSync(SEARCH_CACHE) ? JSON.parse(readFileSync(SEARCH_CACHE, "utf8")) : {};
  const results = new Map<string, Found[]>(SOURCES.map((s) => [s.category, cached[s.category] ?? []]));
  const keep = () => {
    mkdirSync("data", { recursive: true });
    writeFileSync(SEARCH_CACHE, JSON.stringify(Object.fromEntries(results)));
  };

  if (!detailsOnly) {
    const todo = only ? SOURCES.filter((s) => only.includes(s.category)) : SOURCES.filter((s) => fresh || !results.get(s.category)?.length);
    if (only && todo.length !== only.length) throw new Error(`unknown category in --only (have: ${SOURCES.map((s) => s.category).join(", ")})`);
    console.log(`Checking the catalog's Wikidata ids…`);
    await checkIds();
    for (const [i, s] of todo.entries()) {
      console.log(`[${i + 1}/${todo.length}] ${s.category}…`);
      const found = await search(s);
      results.set(s.category, found);
      keep();
      console.log(`  ${found.length} found${found.length >= s.limit * 2 ? " (hit the limit)" : ""}, fame ${found.at(-1)?.fame ?? "-"}–${found[0]?.fame ?? "-"}`);
    }
  }

  const merged = merge(results);
  console.log(`Looking up names, origins and pictures for ${merged.length} foods…`);
  const info = await details(merged.map((f) => f.qid));
  const allNames = merged.map((f) => f.name);
  const foods: ImportedFood[] = merged.flatMap((f) => {
    const d = info.get(f.qid)!;
    if (!d.images.length) return [];
    const origins = [...d.origins].sort();
    const name = answerName(f.name, d.taxon, d.english);
    if (!name || !goodAnswer(name)) return [];
    if (name !== f.name.replace(/^./, (c) => c.toUpperCase())) d.names.add(f.name);
    return [
      {
        qid: f.qid,
        name,
        aliases: cleanAliases(name, [...d.names], allNames),
        category: f.category,
        cuisine: cuisinesFor(origins, d.continents),
        fame: f.fame,
        images: [...new Set(d.images)].slice(0, 3),
        ...(d.commons ? { commons: d.commons } : {}),
      },
    ];
  });
  save(foods);

  const per = new Map<string, number>();
  for (const f of foods) per.set(f.category, (per.get(f.category) ?? 0) + 1);
  const cuisines = new Map<string, number>();
  for (const f of foods) for (const c of f.cuisine) cuisines.set(c, (cuisines.get(c) ?? 0) + 1);
  console.log(`\n${foods.length} foods written to ${IMPORT_FILE}.`);
  console.log(`By category: ${[...per].map(([c, n]) => `${c} ${n}`).join(", ")}`);
  console.log(`By cuisine: ${[...cuisines].map(([c, n]) => `${c} ${n}`).join(", ")}`);
  console.log("Next: npm run foods (photos and licences).");
}

await main();
