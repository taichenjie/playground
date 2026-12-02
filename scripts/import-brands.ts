/*
 * Guess the Brand library import: finds every brand in scripts/brand-catalog.ts
 * on Wikidata (by its English Wikipedia title), and every team with a
 * freely licensed logo in the leagues listed in
 * src/features/brand/categories.ts, then writes src/features/brand/brands.json:
 * names, accepted names, categories, region, fame, logo files, pictures and
 * Commons category.
 *
 * Uses the Wikidata Query Service, and Wikipedia's API only for titles that
 * are redirects, so it also runs in the cloud. No
 * photos are fetched here; `npm run brands` does that next.
 *
 *   npm run brands:import
 */

import { writeFileSync } from "node:fs";
import { LEAGUES, regionOf } from "../src/features/brand/categories.ts";
import type { ImportedBrand } from "../src/features/brand/library.ts";
import { cleanAliases, parseCatalog, teamAliases } from "../src/features/brand/logic.ts";
import { CATALOG, IMPORT_FILE } from "./brand-catalog.ts";
import { chunks, get, sleep, sparql } from "./lib/wikimedia.ts";

const fileOf = (url: string) => decodeURIComponent(url.replace(/^.*Special:FilePath\//, ""));
const list = (s: string | undefined, sep = "|") => (s ? [...new Set(s.split(sep).filter(Boolean))] : []);


/** Shared item details: fame, logos, pictures, Commons category, home countries. */
const DETAILS = `
  OPTIONAL { ?item wikibase:sitelinks ?links }
  OPTIONAL { ?item wdt:P154 ?logo }
  OPTIONAL { ?item wdt:P18 ?image }
  OPTIONAL { ?item wdt:P373 ?commons }
  OPTIONAL { { ?item wdt:P17 ?country } UNION { ?item wdt:P495 ?country } UNION { ?item wdt:P159/wdt:P17 ?country } }`;
const SELECT = `?item ?title (MAX(?links) AS ?fame) (GROUP_CONCAT(DISTINCT ?logo; separator="|") AS ?logos)
  (GROUP_CONCAT(DISTINCT ?image; separator="|") AS ?images) (SAMPLE(?commons) AS ?cat) (GROUP_CONCAT(DISTINCT ?country; separator="|") AS ?countries)`;

async function checkLeagues() {
  const rows = await sparql(`SELECT ?l ?label WHERE { VALUES ?l { ${LEAGUES.map((l) => `wd:${l.qid}`).join(" ")} }
    ?l rdfs:label ?label FILTER(lang(?label) IN ("en", "mul")) }`);
  const bad = LEAGUES.filter((l) => !rows.some((r) => r.l === l.qid && r.label === l.label));
  if (bad.length) throw new Error(`League ids don't match their labels: ${bad.map((l) => `${l.qid} (${l.label})`).join(", ")}`);
}

const entries = parseCatalog(CATALOG);
const brands = new Map<string, ImportedBrand>();
const missing: string[] = [];

console.log(`Checking ${LEAGUES.length} league ids…`);
await checkLeagues();

/** A title as Wikidata stores its English Wikipedia link (MediaWiki's own URL encoding). */
const articleUrl = (title: string) =>
  "https://en.wikipedia.org/wiki/" +
  encodeURIComponent((title[0].toUpperCase() + title.slice(1)).replace(/ /g, "_")).replace(/%(3B|40|24|21|2C|2F|3A|7E|28|29|2A)/g, (m) => decodeURIComponent(m));

/**
 * English Wikipedia titles to Wikidata ids through the query service (the
 * Wikipedia API rate-limits cloud machines). Redirects aren't followed and
 * disambiguation pages are skipped: both are reported for fixing.
 */
async function resolveTitles(titles: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  for (const batch of chunks([...new Set(titles)], 80)) {
    const rows = await sparql(`SELECT ?article ?item WHERE {
      VALUES ?article { ${batch.map((t) => `<${articleUrl(t)}>`).join(" ")} }
      ?article schema:about ?item . FILTER NOT EXISTS { ?item wdt:P31 wd:Q4167410 } }`);
    const byUrl = new Map(rows.map((r) => [r.article, r.item]));
    for (const t of batch) out.set(t, byUrl.get(articleUrl(t)) ?? null);
    await sleep(1000);
  }
  return out;
}

/** Titles the query service couldn't place (redirects, mostly), through Wikipedia's own API, which follows redirects. */
async function viaWikipedia(titles: string[], into: Map<string, string | null>) {
  type Step = { from: string; to: string }[];
  for (const batch of chunks(titles, 50)) {
    const res = await get(
      "https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageprops&ppprop=wikibase_item|disambiguation&titles=" + encodeURIComponent(batch.join("|")),
    );
    const q = ((await res.json()) as { query?: { normalized?: Step; redirects?: Step; pages?: Record<string, { title: string; pageprops?: Record<string, string> }> } }).query ?? {};
    const step = (m: Step = []) => new Map(m.map((x) => [x.from, x.to]));
    const norm = step(q.normalized);
    const redir = step(q.redirects);
    const pages = new Map(Object.values(q.pages ?? {}).map((p) => [p.title, p.pageprops]));
    for (const t of batch) {
      const n = norm.get(t) ?? t;
      const props = pages.get(redir.get(n) ?? n);
      if (props?.wikibase_item && !("disambiguation" in props)) into.set(t, props.wikibase_item);
    }
    await sleep(1000);
  }
}

console.log(`Finding ${entries.length} brand entries…`);
const qids = await resolveTitles(entries.map((e) => e.title));
const unplaced = [...qids].filter(([, q]) => !q).map(([t]) => t);
if (unplaced.length) {
  console.log(`  ${unplaced.length} titles through Wikipedia (redirects)…`);
  await viaWikipedia(unplaced, qids);
}
const details = new Map<string, Record<string, string>>();
for (const batch of chunks([...new Set([...qids.values()].filter((q): q is string => !!q))], 80)) {
  const rows = await sparql(`SELECT ${SELECT} WHERE { VALUES ?item { ${batch.map((q) => `wd:${q}`).join(" ")} } BIND("" AS ?title) ${DETAILS} } GROUP BY ?item ?title`);
  for (const r of rows) details.set(r.item, r);
  await sleep(1000);
}
for (const e of entries) {
  const qid = qids.get(e.title);
  const r = qid ? details.get(qid) : undefined;
  if (!qid || !r) {
    missing.push(`${e.category}: ${e.title}`);
    continue;
  }
  const known = brands.get(qid);
  if (known) {
    // Listed twice: one answer, every category, all the names.
    if (!known.categories.includes(e.category)) known.categories.push(e.category);
    known.aliases = cleanAliases(known.name, [...known.aliases, e.name, ...e.aliases]);
    continue;
  }
  brands.set(qid, {
    qid,
    name: e.name,
    aliases: cleanAliases(e.name, e.aliases),
    categories: [e.category],
    regions: regionOf(list(r.countries)),
    fame: Number(r.fame) || 0,
    logos: list(r.logos).map(fileOf),
    images: list(r.images).map(fileOf),
    ...(r.cat ? { commons: r.cat } : {}),
  });
}

for (const league of LEAGUES) {
  console.log(`Teams in ${league.label}…`);
  // Current members (no end date), still existing, with a logo on Commons.
  const rows = await sparql(`SELECT ${SELECT} WHERE {
    ?item p:P118 ?st . ?st ps:P118 wd:${league.qid} . FILTER NOT EXISTS { ?st pq:P582 [] }
    FILTER NOT EXISTS { ?item wdt:P576 [] }
    ?item wdt:P154 [] .
    ?item rdfs:label ?title FILTER(lang(?title) = "en")
    ${DETAILS}
  } GROUP BY ?item ?title`);
  for (const r of rows) {
    if (brands.has(r.item)) continue;
    brands.set(r.item, {
      qid: r.item,
      name: r.title,
      aliases: teamAliases(r.title, league.category !== "football"),
      categories: [league.category],
      league: league.id,
      regions: regionOf(list(r.countries)),
      fame: Number(r.fame) || 0,
      logos: list(r.logos).map(fileOf),
      images: list(r.images).map(fileOf),
      ...(r.cat ? { commons: r.cat } : {}),
    });
  }
  console.log(`  ${rows.length} with a free logo`);
}

const out = [...brands.values()].sort((a, b) => a.categories[0].localeCompare(b.categories[0]) || b.fame - a.fame);
writeFileSync(IMPORT_FILE, `${out.map((b, i) => (i ? " " : "[") + JSON.stringify(b)).join(",\n")}\n]\n`);
const teams = out.filter((b) => b.league).length;
console.log(`\n${out.length - teams} brands and ${teams} teams written to ${IMPORT_FILE}; ${out.filter((b) => b.logos.length).length} have a logo on Commons.`);
if (missing.length) console.log(`\nNot found on Wikidata (${missing.length}); fix their titles in scripts/brand-catalog.ts:\n  ${missing.join("\n  ")}`);
