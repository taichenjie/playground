/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped Wikidata/Commons API responses */
/*
 * Builds the Guess the Country photo set.
 *
 * For each country in src/features/country/countries.ts it finds freely
 * licensed photos on Wikimedia Commons, sorted into kinds (see PHOTO_KINDS
 * in src/features/country/library.ts):
 *
 *   street, nature, landmark  pictures (P18) of the country's best-known
 *                             cities, squares, streets, mountains, lakes,
 *                             castles, temples… on Wikidata, by how many
 *                             Wikipedias write about them
 *   food, culture             pictures of its dishes, drinks, festivals,
 *                             costumes, dances and instruments (Wikidata
 *                             "country of origin")
 *   flag, map, money          its flag (P41), locator map (P242) and, if no
 *                             other country uses it, its currency's picture
 *   any kind still short      Commons searches in the country's categories
 *                             ("Cuisine of Peru", "Streets in Peru"…)
 *
 * Things that belong to more than one country (Niagara Falls, the euro,
 * a dish two countries claim) are skipped, so every photo has one answer.
 * Each photo is kept only if its licence allows reuse with credit, it passes
 * the automatic photo checks, and (outside flags, maps and money) no single
 * person fills the frame. It's checked in memory and saved as a compressed
 * WebP under a neutral name, straight to Cloudflare R2 when its keys are in
 * .env.local (otherwise to public/countries/), and photos.json records its
 * kind, credit and what it shows. Flags, maps and banknotes are fitted onto
 * a square so nothing is cut off.
 *
 * Incremental and polite: one request at a time, batched lookups, and kinds
 * already full are skipped on later runs.
 *
 *   npm run countries                  every country, filling what's missing
 *   npm run countries -- JP FR         only these countries (ISO codes)
 *   npm run countries -- --known       only the 50 well-known countries
 *   npm run countries -- --dry-run     list what it would fetch, download nothing
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { COUNTRIES, type Country } from "../src/features/country/countries.ts";
import { PHOTO_KINDS, type CountryPhoto, type PhotoKind } from "../src/features/country/library.ts";
import { PHOTO_RULES, checkPhoto } from "../src/lib/guess/quality.ts";
import { loadFaceDetector, measureFace } from "./lib/face-detector.ts";
import { measure } from "./lib/photo-metrics.ts";
import { photoTarget, putPhoto } from "./lib/photo-store.ts";

const OUT_JSON = "src/features/country/photos.json";
/** Wikimedia only serves thumbnails at standard widths (250, 330, 500, 960 …). */
const THUMB = 960;
/** Longest side of the stored WebP. */
const STORED = 720;
const UA = "PlaygroundCountryBuilder/0.1 (offline build script)";

/** Photos to aim for per kind: a well-known country gets about 35, a smaller one about 15. */
const TARGET: Record<"known" | "more", Record<PhotoKind, number>> = {
  known: { street: 8, nature: 6, food: 6, culture: 6, landmark: 6, flag: 1, map: 1, money: 1 },
  more: { street: 3, nature: 3, food: 2, culture: 2, landmark: 3, flag: 1, map: 1, money: 1 },
};

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const onlyKnown = args.includes("--known");
const picked = new Set(args.filter((a) => /^[A-Za-z]{2}$/.test(a)).map((a) => a.toUpperCase()));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polite GET: one request at a time, honouring Retry-After and backing off on 429/5xx. */
async function get(url: string, accept = "application/json"): Promise<Response> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: accept } });
    if (res.ok) return res;
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get("retry-after")) * 1000 || 10_000 * (attempt + 1);
      console.log(`  busy (${res.status}), waiting ${Math.round(wait / 1000)}s…`);
      await sleep(wait);
      continue;
    }
    throw new Error(`${res.status} ${url}`);
  }
  throw new Error(`gave up on ${url}`);
}
const getJSON = async (url: string): Promise<any> => (await get(url)).json();

/** Runs a Wikidata query; rows come back as plain strings. */
async function sparql(query: string): Promise<Record<string, string>[]> {
  const data = await getJSON("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(query));
  await sleep(500);
  return data.results.bindings.map((b: any) => Object.fromEntries(Object.entries(b).map(([k, v]: [string, any]) => [k, String(v.value)])));
}
const qidOf = (uri: string) => uri.replace(/^.*\//, "");
const fileOf = (uri: string) => decodeURIComponent(uri.replace(/^.*Special:FilePath\//, "")).replace(/_/g, " ");

const strip = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();
/** Licences that allow reuse with credit: Creative Commons (CC0, BY, BY-SA), public domain and government open licences. */
const FREE = /^(cc0|public domain|pd\b|pd-|cc[ -]by|ogl|godl|kogl type 1$|attribution$)/i;
const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/* ---------- What a Wikidata item is ---------- */

/** Classes whose subclasses decide a kind. An item counts as the first kind one of its classes falls under. */
const ROOTS: Record<"street" | "nature" | "landmark" | "food" | "culture", string[]> = {
  // square, street, neighbourhood, old town, market, marketplace, city, big city
  street: ["Q174782", "Q79007", "Q123705", "Q676050", "Q37654", "Q330284", "Q515", "Q1549591"],
  // mountain, lake, national park, waterfall, beach, island, volcano, river, desert, valley, cave, glacier, fjord, cape, bay, nature reserve
  nature: ["Q8502", "Q23397", "Q46169", "Q34038", "Q40080", "Q23442", "Q8072", "Q4022", "Q8514", "Q39816", "Q35509", "Q35666", "Q45776", "Q185113", "Q39594", "Q179049"],
  // tourist attraction, monument, architectural landmark, palace, castle, temple, religious building, tower, bridge, archaeological site, fortification, garden
  landmark: ["Q570116", "Q4989906", "Q2319498", "Q16560", "Q23413", "Q44539", "Q24398318", "Q12518", "Q12280", "Q839954", "Q57821", "Q1107656"],
  // food, drink, dish
  food: ["Q2095", "Q40050", "Q746549"],
  // traditional costume, dance, musical instrument, sport, festival, holiday
  culture: ["Q3172759", "Q11639", "Q34379", "Q349", "Q132241", "Q1445650"],
};
type ItemKind = keyof typeof ROOTS;
/** Order to try when a class falls under several roots (a castle on an island is a landmark). */
const KIND_ORDER: ItemKind[] = ["food", "culture", "landmark", "street", "nature"];

const CLASS_CACHE = "data/country-classes.json";
const classKinds: Record<string, ItemKind | null> = existsSync(CLASS_CACHE) ? JSON.parse(readFileSync(CLASS_CACHE, "utf8")) : {};

/** Works out which kind (if any) each class belongs to, a few hundred classes per query. */
async function classify(classes: string[]) {
  const todo = classes.filter((c) => !(c in classKinds));
  for (const batch of chunks(todo, 150)) {
    const roots = Object.entries(ROOTS).flatMap(([kind, qs]) => qs.map((q) => `(wd:${q} "${kind}")`));
    const rows = await sparql(
      `SELECT DISTINCT ?cls ?kind WHERE { VALUES ?cls { ${batch.map((c) => `wd:${c}`).join(" ")} } VALUES (?root ?kind) { ${roots.join(" ")} } ?cls wdt:P279* ?root. }`,
    );
    const found = new Map<string, Set<ItemKind>>();
    for (const r of rows) {
      const c = qidOf(r.cls);
      if (!found.has(c)) found.set(c, new Set());
      found.get(c)!.add(r.kind as ItemKind);
    }
    for (const c of batch) classKinds[c] = KIND_ORDER.find((k) => found.get(c)?.has(k)) ?? null;
  }
  if (!dryRun) {
    mkdirSync("data", { recursive: true });
    writeFileSync(CLASS_CACHE, JSON.stringify(classKinds));
  }
}

/* ---------- Finding candidates ---------- */

type Candidate = { kind: PhotoKind; file: string; subject: string; qid?: string; score: number };

/** Words in a file name that mean it isn't a photo of the place: maps, logos, collages, diagrams. */
const NOT_A_PHOTO = /\b(map|karte|carte|mapa|logo|coat of arms|emblem|seal|montage|collage|collection|diagram|plan|chart|location|locator|flag|banner|svg|satellite|from space|relief|topographic|nasa|landsat|modis)\b/i;

type CountryInfo = { qid: string; commons: string; flag: string | null; map: string | null; currency: string | null; continents: string[] };

/** Every country's Wikidata item, flag, locator map, Commons category and currency. */
async function countryInfo(list: Country[]): Promise<Map<string, CountryInfo>> {
  const byIso = list.filter((c) => !c.qid);
  const rows = await sparql(
    `SELECT ?iso ?c ?sl WHERE { VALUES ?iso { ${byIso.map((c) => `"${c.id}"`).join(" ")} } ?c wdt:P297 ?iso; wikibase:sitelinks ?sl. FILTER NOT EXISTS { ?c wdt:P31 wd:Q3024240 } }`,
  );
  const qids = new Map<string, string>(list.filter((c) => c.qid).map((c) => [c.id, c.qid!]));
  // A code can belong to several items (a kingdom and its main country); the best-known wins.
  const best = new Map<string, number>();
  for (const r of rows) {
    if ((best.get(r.iso) ?? -1) < Number(r.sl)) {
      best.set(r.iso, Number(r.sl));
      qids.set(r.iso, qidOf(r.c));
    }
  }
  const info = new Map<string, CountryInfo>();
  const details = await sparql(
    `SELECT ?c ?flag ?map ?commons ?cur ?cont WHERE {
      VALUES ?c { ${[...qids.values()].map((q) => `wd:${q}`).join(" ")} }
      OPTIONAL { ?c wdt:P41 ?flag } OPTIONAL { ?c wdt:P242 ?map } OPTIONAL { ?c wdt:P373 ?commons }
      OPTIONAL { ?c wdt:P38 ?cur } OPTIONAL { ?c wdt:P30 ?cont }
    }`,
  );
  const rowsFor = new Map<string, Record<string, string>[]>();
  for (const r of details) rowsFor.set(qidOf(r.c), [...(rowsFor.get(qidOf(r.c)) ?? []), r]);
  for (const c of list) {
    const qid = qids.get(c.id);
    const rs = qid ? rowsFor.get(qid) : undefined;
    if (!qid || !rs) {
      console.log(`  ! ${c.name}: not found on Wikidata`);
      continue;
    }
    const first = (k: string) => rs.find((r) => r[k])?.[k] ?? null;
    const currencies = [...new Set(rs.map((r) => r.cur).filter(Boolean))];
    info.set(c.id, {
      qid,
      commons: first("commons") ?? c.name,
      flag: first("flag") && fileOf(first("flag")!),
      map: first("map") && fileOf(first("map")!),
      // Several currencies (a country that also uses the dollar): none is a clean clue.
      currency: currencies.length === 1 ? qidOf(currencies[0]) : null,
      continents: [...new Set(rs.map((r) => r.cont).filter(Boolean).map(qidOf))],
    });
  }
  return info;
}

/** Wikidata items for one country with a picture: things located there, and things that come from there. */
async function itemCandidates(c: Country, qid: string): Promise<Candidate[]> {
  const min = c.known ? 8 : 2;
  const located = await sparql(
    `SELECT ?item ?label ?sl ?image ?cls ?other ?admin WHERE {
      ?item wdt:P17 wd:${qid}; wikibase:sitelinks ?sl. FILTER(?sl >= ${min})
      ?item wdt:P18 ?image; wdt:P31 ?cls.
      OPTIONAL { ?item wdt:P17 ?other. FILTER(?other != wd:${qid}) }
      BIND(EXISTS { ?item wdt:P150 [] } AS ?admin)
      OPTIONAL { ?item rdfs:label ?label. FILTER(LANG(?label) = "en") }
    }`,
  );
  const origin = await sparql(
    `SELECT ?item ?label ?sl ?image ?cls ?other WHERE {
      ?item wdt:P495 wd:${qid}; wikibase:sitelinks ?sl; wdt:P18 ?image; wdt:P31 ?cls.
      OPTIONAL { ?item wdt:P495 ?other. FILTER(?other != wd:${qid}) }
      OPTIONAL { ?item rdfs:label ?label. FILTER(LANG(?label) = "en") }
    }`,
  );
  await classify([...new Set([...located, ...origin].map((r) => qidOf(r.cls)))]);

  // Group rows by item. Something also in (or also from) another country is dropped, so every photo has one answer.
  type Item = { label: string; sl: number; images: Set<string>; kinds: Set<ItemKind>; here: boolean; from: boolean; shared: boolean; admin: boolean };
  const items = new Map<string, Item>();
  for (const [rows, fromHere] of [
    [located, false],
    [origin, true],
  ] as const) {
    for (const r of rows) {
      const id = qidOf(r.item);
      const it: Item = items.get(id) ?? { label: r.label ?? id, sl: Number(r.sl), images: new Set(), kinds: new Set(), here: false, from: false, shared: false, admin: false };
      it.images.add(fileOf(r.image));
      const kind = classKinds[qidOf(r.cls)];
      if (kind) it.kinds.add(kind);
      if (fromHere) it.from = true;
      else it.here = true;
      if (r.other) it.shared = true;
      if (r.admin === "true") it.admin = true;
      items.set(id, it);
    }
  }
  const out: Candidate[] = [];
  for (const [id, it] of items) {
    if (it.shared || !it.kinds.size) continue;
    const kind = KIND_ORDER.find((k) => it.kinds.has(k))!;
    // Dishes count when they come from the country; places when they're in it; festivals and costumes either way.
    if (kind === "food" && !it.from) continue;
    if ((kind === "street" || kind === "nature" || kind === "landmark") && !it.here) continue;
    // Regions and provinces show up as landmarks or nature (a World Heritage listing); only cities are welcome, as street scenes.
    if (it.admin && kind !== "street") continue;
    // One picture per item, so a round's photos show different things.
    const file = [...it.images].find((f) => !NOT_A_PHOTO.test(f) && /\.(jpe?g|png|webp|tiff?)$/i.test(f));
    if (file) out.push({ kind, file, subject: it.label, qid: id, score: it.sl });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Commons categories to search when a kind is short, e.g. "Cuisine of Peru". */
const CATEGORY_SEARCH: Record<ItemKind, string[]> = {
  street: ["Streets in", "Squares in", "Markets in"],
  nature: ["Landscapes of", "Mountains of", "Beaches of"],
  food: ["Cuisine of", "Food of"],
  culture: ["Festivals in", "Clothing of", "Dances of"],
  landmark: ["Tourist attractions in", "Buildings in"],
};

async function commonsSearch(kind: ItemKind, category: string, limit: number): Promise<Candidate[]> {
  const out: Candidate[] = [];
  for (const prefix of CATEGORY_SEARCH[kind]) {
    const q = `deepcat:"${prefix} ${category}" filetype:bitmap`;
    let data: any;
    try {
      data = await getJSON(
        `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=${limit * 3}&srsearch=${encodeURIComponent(q)}`,
      );
    } catch (e) {
      console.log(`    Commons search failed (${(e as Error).message.slice(0, 60)})`);
      break;
    }
    await sleep(500);
    for (const hit of data.query?.search ?? []) {
      const file = String(hit.title).replace(/^File:/, "");
      if (NOT_A_PHOTO.test(file)) continue;
      out.push({ kind, file, subject: `${prefix} ${category}`, score: 0 });
    }
    if (out.length >= limit * 3) break;
  }
  return out;
}

/* ---------- Commons file details, downloading and checking ---------- */

type FileInfo = { thumb: string; credit: CountryPhoto["credit"] } | null;

/** Licence, author and a thumbnail URL for up to 50 files per request. Non-free files come back null. */
async function fileInfo(files: string[]): Promise<Map<string, FileInfo>> {
  const out = new Map<string, FileInfo>();
  // Up to 50 titles a request, but long non-Latin titles can make the URL too long (414), so cap its length too.
  const batches: string[][] = [];
  for (const f of files) {
    const last = batches.at(-1);
    const len = (b: string[]) => encodeURIComponent(b.map((x) => `File:${x}`).join("|")).length;
    if (last && last.length < 50 && len([...last, f]) <= 6000) last.push(f);
    else batches.push([f]);
  }
  for (const batch of batches) {
    const data = await getJSON(
      "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=" +
        THUMB +
        "&titles=" +
        encodeURIComponent(batch.map((f) => `File:${f}`).join("|")),
    );
    await sleep(300);
    const norm = new Map<string, string>((data.query?.normalized ?? []).map((n: any) => [n.to, n.from]));
    for (const page of Object.values(data.query?.pages ?? {}) as any[]) {
      const title = String(page.title).replace(/^File:/, "");
      const asked = (norm.get(page.title) ?? page.title).replace(/^File:/, "");
      const ii = page.imageinfo?.[0];
      const meta = ii?.extmetadata ?? {};
      const license = String(meta.LicenseShortName?.value ?? "");
      const nonFree = String(meta.NonFree?.value ?? "") === "true";
      if (!ii || nonFree || !FREE.test(license)) {
        out.set(asked, null);
        out.set(title, null);
        continue;
      }
      const info = {
        thumb: ii.thumburl ?? ii.url,
        credit: {
          artist: strip(String(meta.Artist?.value ?? "")).slice(0, 120) || "Unknown author",
          license,
          licenseUrl: String(meta.LicenseUrl?.value ?? ""),
          source: ii.descriptionurl,
        },
      };
      out.set(asked, info);
      out.set(title, info);
    }
  }
  return out;
}

const FINISHERS: PhotoKind[] = ["flag", "map", "money"];
const PAPER = { r: 243, g: 237, b: 226 };

/**
 * Downloads one file and converts it to WebP (not stored yet). Flags, maps and
 * money are fitted whole onto a square of paper colour so the game's square
 * crop can't cut them; photos keep their shape, longest side STORED.
 */
async function prepare(thumb: string, kind: PhotoKind): Promise<{ id: string; image: string; data: Buffer; width: number; height: number }> {
  const raw = Buffer.from(await (await get(thumb, "image/*")).arrayBuffer());
  const img = FINISHERS.includes(kind)
    ? sharp(raw, { density: 200 })
        .flatten({ background: PAPER })
        .resize(STORED - 80, STORED - 80, { fit: "inside" })
        .extend({ top: 40, bottom: 40, left: 40, right: 40, background: PAPER })
        .resize(STORED, STORED, { fit: "contain", background: PAPER })
    : sharp(raw).rotate().resize(STORED, STORED, { fit: "inside", withoutEnlargement: true });
  const { data, info } = await img.webp({ quality: 72 }).toBuffer({ resolveWithObject: true });
  const id = createHash("sha256").update(data).digest("hex").slice(0, 10);
  return { id, image: `countries/${id}.webp`, data, width: info.width, height: info.height };
}

/** The photo checks, plus: outside flags, maps and money, nobody's face may be the subject (no portraits of passers-by). */
async function checks(data: Buffer, kind: PhotoKind): Promise<CountryPhoto["checks"]> {
  const metrics = await measure(data);
  const verdict = checkPhoto(metrics, FINISHERS.includes(kind) ? { ...PHOTO_RULES, minContrast: 10, minSharpness: 0 } : PHOTO_RULES);
  const failures = [...verdict.failures];
  if (!FINISHERS.includes(kind)) {
    const face = await measureFace(data);
    const size = face.size ?? Math.sqrt(face.area);
    if (face.count > 0 && size >= 0.18) failures.push("a person is the subject");
  }
  return { passed: failures.length === 0, failures };
}

/* ---------- Main ---------- */

const photos: CountryPhoto[] = existsSync(OUT_JSON) ? JSON.parse(readFileSync(OUT_JSON, "utf8")) : [];
const save = () => {
  photos.sort((a, b) => a.country.localeCompare(b.country) || PHOTO_KINDS.indexOf(a.kind) - PHOTO_KINDS.indexOf(b.kind) || a.id.localeCompare(b.id));
  writeFileSync(OUT_JSON, JSON.stringify(photos, null, 1) + "\n");
};

const list = COUNTRIES.filter((c) => (!picked.size || picked.has(c.id)) && (!onlyKnown || c.known));
console.log(`Looking up ${list.length} countries on Wikidata…`);
const infos = await countryInfo(COUNTRIES);
// A currency used by two countries (the euro, the CFA franc) can't be a clue.
const currencyUsers = new Map<string, number>();
for (const i of infos.values()) if (i.currency) currencyUsers.set(i.currency, (currencyUsers.get(i.currency) ?? 0) + 1);

const CONTINENT_QID: Record<string, string> = { europe: "Q46", asia: "Q48", africa: "Q15", "north-america": "Q49", "south-america": "Q18", oceania: "Q55643" };

if (!dryRun) {
  console.log(photoTarget === "r2" ? "New photos go straight to R2." : "New photos go to public/countries (no R2 keys).");
  console.log("Loading the face detector…");
  await loadFaceDetector();
}

const tally = { added: 0, failedChecks: 0, notFree: 0 };
for (const [n, c] of list.entries()) {
  const info = infos.get(c.id);
  if (!info) continue;
  if (info.continents.length && !info.continents.includes(CONTINENT_QID[c.continent]) && c.continent !== "oceania") {
    console.log(`  ! ${c.name}: countries.ts says ${c.continent}, Wikidata says ${info.continents.join(", ")}`);
  }
  const target = TARGET[c.known ? "known" : "more"];
  const have = (kind: PhotoKind) => photos.filter((p) => p.country === c.id && p.kind === kind && p.status !== "rejected" && p.checks.passed).length;
  const short = PHOTO_KINDS.filter((k) => have(k) < target[k]);
  if (!short.length) continue;
  console.log(`[${n + 1}/${list.length}] ${c.name}: needs ${short.map((k) => `${target[k] - have(k)} ${k}`).join(", ")}`);

  // Candidates, best first, for the kinds still short.
  const candidates: Candidate[] = [];
  if (short.includes("flag") && info.flag) candidates.push({ kind: "flag", file: info.flag, subject: `Flag of ${c.name}`, score: 0 });
  if (short.includes("map") && info.map) candidates.push({ kind: "map", file: info.map, subject: `${c.name} on the map`, score: 0 });
  if (short.includes("money") && info.currency && currencyUsers.get(info.currency) === 1) {
    const rows = await sparql(`SELECT ?image WHERE { wd:${info.currency} wdt:P18 ?image } LIMIT 2`);
    for (const r of rows) candidates.push({ kind: "money", file: fileOf(r.image), subject: `Money of ${c.name}`, score: 0 });
  }
  const itemKinds = short.filter((k): k is ItemKind => k in ROOTS);
  if (itemKinds.length) {
    const items = await itemCandidates(c, info.qid);
    for (const kind of itemKinds) {
      const mine = items.filter((x) => x.kind === kind);
      candidates.push(...mine);
      if (mine.length >= (target[kind] - have(kind)) * 2) continue;
      if (dryRun) console.log(`    ${kind}: would also search Commons under "${CATEGORY_SEARCH[kind][0]} ${info.commons}"`);
      else candidates.push(...(await commonsSearch(kind, info.commons, target[kind] - have(kind))));
    }
  }

  const known = new Set(photos.filter((p) => p.country === c.id).map((p) => p.file));
  const fresh = candidates.filter((x, i) => !known.has(x.file) && candidates.findIndex((y) => y.file === x.file) === i);
  if (dryRun) {
    for (const kind of short) {
      const mine = fresh.filter((x) => x.kind === kind).slice(0, target[kind] - have(kind));
      console.log(`    ${kind}: ${mine.map((x) => x.subject).join(" · ") || "(none found)"}`);
    }
    continue;
  }

  const details = await fileInfo(fresh.map((x) => x.file));
  for (const kind of short) {
    let need = target[kind] - have(kind);
    for (const x of fresh.filter((f) => f.kind === kind)) {
      if (need <= 0) break;
      const d = details.get(x.file);
      if (!d) {
        tally.notFree++;
        continue;
      }
      try {
        const s = await prepare(d.thumb, kind);
        if (photos.some((p) => p.id === s.id)) continue;
        const result = await checks(s.data, kind);
        // Failed photos stay listed (so they aren't fetched again), but only passing ones are stored.
        if (result.passed) await putPhoto(s.image, s.data);
        photos.push({
          id: s.id,
          country: c.id,
          kind,
          image: s.image,
          subject: x.subject,
          ...(x.qid ? { qid: x.qid } : {}),
          file: x.file,
          credit: d.credit,
          width: s.width,
          height: s.height,
          checks: result,
          status: "unreviewed",
        });
        if (result.passed) {
          need--;
          tally.added++;
        } else {
          tally.failedChecks++;
        }
        await sleep(400);
      } catch (e) {
        console.log(`    couldn't fetch ${x.file}: ${(e as Error).message}`);
      }
    }
    if (need > 0) console.log(`    ${kind}: ${need} short`);
  }
  save();
}

if (!dryRun) save();
console.log(`\nDone: ${tally.added} photos added, ${tally.failedChecks} failed the checks, ${tally.notFree} not freely licensed.`);
console.log(`${photos.filter((p) => p.checks.passed && p.status !== "rejected").length} playable photos for ${new Set(photos.map((p) => p.country)).size} countries in ${OUT_JSON}.`);
