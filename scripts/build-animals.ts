/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped Wikidata/Commons API responses */
/*
 * Builds Guess the Animal's library in two steps.
 *
 * 1. The list (works anywhere): every animal in src/features/animal/roster.ts
 *    is looked up on Wikidata by its English Wikipedia title. Its other
 *    English names and scientific name become accepted answers, and the
 *    number of Wikipedias writing about it becomes its fame, which seeds how
 *    hard it is. Written to src/features/animal/animals.json. Titles that
 *    can't be found are listed so the roster can be fixed.
 *
 * 2. The photos (run on the laptop: Wikimedia Commons rate-limits cloud
 *    machines): for each animal, freely licensed photos from Commons, best
 *    first: its Wikidata picture, then Commons files marked as depicting it
 *    that passed Commons' quality or featured review, then any file marked as
 *    depicting it, then its Commons category. Up to ADULT photos of grown
 *    animals and BABY of young ones (cubs, chicks, calves…). Each must have a
 *    reuse-with-credit licence, pass the automatic photo checks and not have a
 *    person as the subject. It's saved as a compressed WebP in
 *    public/animals/ under a neutral name, with the point the zoom starts
 *    from; photos.json records its credit.
 *
 * Incremental and polite: one request at a time, batched lookups, and
 * animals with enough photos are skipped on later runs.
 *
 *   npm run animals                        the list, then photos for every animal still short
 *   npm run animals -- --list              only step 1
 *   npm run animals -- --limit 20          photos for the first 20 animals still short
 *   npm run animals -- Lion "Red panda"    photos for these animals only (shown names)
 *   npm run animals -- --dry-run           list what it would fetch, download nothing
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { bestFocus, type Animal, type AnimalPhoto, type PhotoKind } from "../src/features/animal/logic.ts";
import { rosterEntries } from "../src/features/animal/roster.ts";
import { PHOTO_RULES, checkPhoto } from "../src/lib/guess/quality.ts";
import { loadFaceDetector, measureFace } from "./lib/face-detector.ts";
import { measure } from "./lib/photo-metrics.ts";
import { contentGate, closeContentModels } from "./lib/content-gate.ts";

const LIST_JSON = "src/features/animal/animals.json";
const PHOTOS_JSON = "src/features/animal/photos.json";
const OUT_DIR = "public/animals";
/** Wikimedia only serves thumbnails at standard widths (250, 330, 500, 960 …). */
const THUMB = 960;
/** Longest side of the stored WebP. The zoom starts 5× in, so a bit more than other sections. */
const STORED = 900;
/** How far in the zoom starts (keep in step with the Animal setup), for sizing the focus patch. */
const ZOOM_FROM = 5;
/** Photos to aim for per animal. */
const ADULT = 4;
const BABY = 1;
const UA = "PlaygroundAnimalBuilder/0.1 (offline build script)";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const listOnly = args.includes("--list");
const limitAt = args.indexOf("--limit");
const limit = limitAt >= 0 ? Number(args[limitAt + 1]) || Infinity : Infinity;
const picked = new Set(args.filter((a, i) => !a.startsWith("--") && !(limitAt >= 0 && i === limitAt + 1)).map((a) => a.toLowerCase()));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Polite GET: one request at a time, honouring Retry-After and backing off on 429/5xx. */
async function get(url: string, accept = "application/json"): Promise<Response> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: accept } });
    if (res.ok) return res;
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get("retry-after")) * 1000 || 10_000 * (attempt + 1);
      console.log(`  busy (${res.status}), waiting ${Math.round(wait / 1000)}s…`);
      await res.body?.cancel();
      await sleep(wait);
      continue;
    }
    throw new Error(`${res.status} ${url.slice(0, 160)}`);
  }
  throw new Error(`gave up on ${url.slice(0, 160)}`);
}
const getJSON = async (url: string): Promise<any> => {
  const text = await (await get(url)).text();
  try {
    return JSON.parse(text);
  } catch {
    // Commons answers a rate limit with a plain-text page and status 200.
    throw new Error(`not JSON (${text.slice(0, 60).replace(/\s+/g, " ")})`);
  }
};

const strip = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();
/** Licences that allow reuse with credit: Creative Commons (CC0, BY, BY-SA), public domain and government open licences. */
const FREE = /^(cc0|public domain|pd\b|pd-|cc[ -]by|ogl|godl|kogl type 1$|attribution$)/i;

/* ---------- Step 1: the list ---------- */

/** Sister projects that are not language Wikipedias. */
const NOT_WIKIPEDIA = new Set(["commonswiki", "specieswiki", "metawiki", "mediawikiwiki", "wikidatawiki", "incubatorwiki", "outreachwiki", "foundationwiki", "wikimaniawiki", "sourceswiki"]);
const wikipediaCount = (sitelinks: Record<string, unknown> = {}) => Object.keys(sitelinks).filter((k) => /^[a-z_]+wiki$/.test(k) && !NOT_WIKIPEDIA.has(k)).length;
const firstString = (claims: any[] = []): string | null => claims.find((c) => c.rank !== "deprecated" && typeof c.mainsnak?.datavalue?.value === "string")?.mainsnak.datavalue.value ?? null;

/** An English name from Wikidata worth accepting: short, no digits or brackets. */
const goodAlias = (s: string) => s.length <= 40 && !/[\d()[\]:;/]/.test(s) && !/\b(species|genus|family|subspecies|breed of)\b/i.test(s);

type Extra = { qid: string; image: string | null; commons: string | null };

async function buildList(): Promise<{ animals: Animal[]; extra: Map<string, Extra> }> {
  const entries = rosterEntries();
  console.log(`Looking up ${entries.length} animals on Wikidata…`);
  // English Wikipedia knows each title's Wikidata item, following redirects ("Grey wolf" → "Wolf").
  const qidOf = new Map<string, string>();
  for (const batch of chunks(entries, 50)) {
    const data = await getJSON(
      "https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageprops&ppprop=wikibase_item&titles=" +
        encodeURIComponent(batch.map((e) => e.title).join("|")),
    );
    const final = new Map<string, string>();
    for (const page of Object.values<any>(data.query?.pages ?? {})) if (page.pageprops?.wikibase_item) final.set(page.title, page.pageprops.wikibase_item);
    const hop = (t: string, steps: any[] = []) => steps.find((x: any) => x.from === t)?.to ?? t;
    for (const e of batch) {
      const t = hop(hop(e.title, data.query?.normalized), data.query?.redirects);
      const qid = final.get(t);
      if (qid) qidOf.set(e.title, qid);
    }
    await sleep(500);
  }
  const found = new Map<string, any>();
  for (const batch of chunks([...new Set(qidOf.values())], 50)) {
    const data = await getJSON(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels|aliases|claims|sitelinks&languages=en&ids=${batch.join("|")}`,
    );
    for (const e of Object.values<any>(data.entities ?? {})) if (e.id && !("missing" in e)) found.set(e.id, e);
    await sleep(800);
  }
  const animals: Animal[] = [];
  const extra = new Map<string, Extra>();
  const missing: string[] = [];
  const seen = new Map<string, string>();
  for (const r of entries) {
    const e = found.get(qidOf.get(r.title) ?? "");
    if (!e) {
      missing.push(r.title);
      continue;
    }
    const classes = (e.claims?.P31 ?? []).map((c: any) => c.mainsnak?.datavalue?.value?.id);
    if (classes.includes("Q4167410")) {
      console.log(`  ! "${r.title}" is a disambiguation page; skipped`);
      continue;
    }
    if (!e.claims?.P225 && !["dog-breeds", "cat-breeds", "farm", "pets"].includes(r.category))
      console.log(`  ? "${r.title}" (${e.id}, ${e.labels?.en?.value}) has no taxon name; check it's the animal`);
    if (seen.has(e.id)) {
      console.log(`  ! "${r.title}" is the same Wikidata item as "${seen.get(e.id)}"; skipped`);
      continue;
    }
    seen.set(e.id, r.title);
    const label = e.labels?.en?.value as string | undefined;
    const scientific = firstString(e.claims?.P225);
    const wd = [label, ...(e.aliases?.en ?? []).map((a: any) => a.value as string), scientific].filter((x): x is string => !!x && goodAlias(x));
    const lower = r.name.toLowerCase();
    const aliases: string[] = [];
    for (const x of [...r.aliases, ...wd].map((v) => v.trim())) {
      if (x && x.toLowerCase() !== lower && !aliases.some((y) => y.toLowerCase() === x.toLowerCase())) aliases.push(x);
    }
    const id = `animal-${e.id.toLowerCase()}`;
    animals.push({ id, qid: e.id, title: r.title, name: r.name, aliases, category: r.category, regions: r.regions, fame: wikipediaCount(e.sitelinks) });
    const p18 = (e.claims?.P18 ?? []).find((c: any) => c.rank === "preferred") ?? (e.claims?.P18 ?? []).find((c: any) => c.rank !== "deprecated");
    extra.set(id, { qid: e.id, image: p18?.mainsnak?.datavalue?.value ?? null, commons: firstString(e.claims?.P373) });
  }
  if (missing.length) console.log(`  Not found on Wikidata (fix the titles in roster.ts): ${missing.join(" · ")}`);
  console.log(`  ${animals.length} animals found.`);
  return { animals, extra };
}

/* ---------- Step 2: photos ---------- */

type Candidate = { file: string; kind: PhotoKind; why: string };

/** Not photos of a living animal: drawings, maps, skeletons, museum specimens, stamps… */
const NOT_A_PHOTO =
  /\.(svg|gif|tiff?|pdf|djvu|webm|ogv|ogg|mp3|wav)$|\b(map|range|distribution|skull|skelet|specimen|museum|taxiderm|mount(ed)?|stamp|coin|drawing|illustration|painting|plate|diagram|logo|sculpture|statue|fossil|cartoon|toy|plush|egg|eggs|dead|roadkill|carcass|meat|fillet|dish|cooked)\b/i;
const BABY_WORDS = "cub OR cubs OR calf OR chick OR chicks OR juvenile OR baby OR young OR kitten OR puppy OR foal OR lamb OR piglet OR duckling OR gosling OR joey OR hatchling OR fledgling OR cygnet OR fawn OR pup";

async function searchFiles(query: string, n: number): Promise<string[]> {
  const data = await getJSON(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=${n}&srsearch=${encodeURIComponent(query)}`,
  );
  await sleep(500);
  return (data.query?.search ?? []).map((h: any) => String(h.title).replace(/^File:/, "")).filter((f: string) => !NOT_A_PHOTO.test(f));
}

/** Files to try for one animal, best first. */
async function candidatesFor(a: Animal, x: Extra, needAdult: number, needBaby: number): Promise<Candidate[]> {
  const out: Candidate[] = [];
  const depicts = `haswbstatement:P180=${x.qid}`;
  if (needAdult > 0) {
    if (x.image && !NOT_A_PHOTO.test(x.image)) out.push({ file: x.image, kind: "adult", why: "Wikidata picture" });
    // Commons' own reviews: quality images (Q63348049), featured pictures (Q63348069).
    for (const f of await searchFiles(`${depicts} haswbstatement:P6731=Q63348069|P6731=Q63348049 filetype:bitmap -${BABY_WORDS.split(" OR ").join(" -")}`, 12))
      out.push({ file: f, kind: "adult", why: "Commons quality/featured" });
    if (out.length < needAdult * 3) for (const f of await searchFiles(`${depicts} filetype:bitmap`, 15)) out.push({ file: f, kind: "adult", why: "depicts" });
    if (out.length < needAdult * 3 && x.commons) for (const f of await searchFiles(`incategory:"${x.commons}" filetype:bitmap`, 15)) out.push({ file: f, kind: "adult", why: "category" });
  }
  if (needBaby > 0) {
    for (const f of await searchFiles(`${depicts} filetype:bitmap (${BABY_WORDS})`, 8)) out.push({ file: f, kind: "baby", why: "depicts, young" });
  }
  return out.filter((c, i) => out.findIndex((d) => d.file === c.file) === i);
}

type FileInfo = { thumb: string; credit: AnimalPhoto["credit"] } | null;

/** Licence, author and a thumbnail URL for up to 50 files per request. Non-free files come back null. */
async function fileInfo(files: string[]): Promise<Map<string, FileInfo>> {
  const out = new Map<string, FileInfo>();
  for (const batch of chunks(files, 50)) {
    const data = await getJSON(
      "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=" +
        THUMB +
        "&titles=" +
        encodeURIComponent(batch.map((f) => `File:${f}`).join("|")),
    );
    await sleep(300);
    const norm = new Map<string, string>((data.query?.normalized ?? []).map((n: any) => [n.to, n.from]));
    for (const page of Object.values<any>(data.query?.pages ?? {})) {
      const title = String(page.title).replace(/^File:/, "");
      const asked = (norm.get(page.title) ?? page.title).replace(/^File:/, "");
      const ii = page.imageinfo?.[0];
      const meta = ii?.extmetadata ?? {};
      const license = String(meta.LicenseShortName?.value ?? "");
      const nonFree = String(meta.NonFree?.value ?? "") === "true";
      const info: FileInfo =
        !ii || nonFree || !FREE.test(license)
          ? null
          : {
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

/** Downloads one file and stores it as WebP, longest side STORED. */
async function store(thumb: string): Promise<{ id: string; image: string; path: string; width: number; height: number }> {
  const raw = Buffer.from(await (await get(thumb, "image/*")).arrayBuffer());
  const { data, info } = await sharp(raw).rotate().resize(STORED, STORED, { fit: "inside", withoutEnlargement: true }).webp({ quality: 74 }).toBuffer({ resolveWithObject: true });
  const id = createHash("sha256").update(data).digest("hex").slice(0, 10);
  const image = `animals/${id}.webp`;
  const path = join("public", image);
  writeFileSync(path, data);
  return { id, image, path, width: info.width, height: info.height };
}

/** Where the zoom starts: the most detailed patch of the square the game shows (see bestFocus). */
const FOCUS_GRID = 72;
async function focusOf(path: string): Promise<[number, number]> {
  const { data } = await sharp(path)
    .resize(FOCUS_GRID, FOCUS_GRID, { fit: "cover", position: "centre" })
    .greyscale()
    .convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const edges = Array.from(data, (v) => Math.abs(v - 128));
  return bestFocus(edges, FOCUS_GRID, FOCUS_GRID / ZOOM_FROM);
}

/** The photo checks, plus: nobody's face may be the subject (no keepers or tourists holding the animal). */
async function checks(path: string): Promise<AnimalPhoto["checks"]> {
  const verdict = checkPhoto(await measure(path), PHOTO_RULES);
  const failures = [...verdict.failures];
  const face = await measureFace(path);
  const size = face.size ?? Math.sqrt(face.area);
  if (face.count > 0 && face.score >= 0.6 && size >= 0.15) failures.push("a person is the subject");
  return { passed: failures.length === 0, failures };
}

/* ---------- Main ---------- */

const { animals, extra } = await buildList();
if (!dryRun) {
  writeFileSync(LIST_JSON, JSON.stringify(animals, null, 1) + "\n");
  console.log(`Wrote ${LIST_JSON}.`);
}
if (listOnly) process.exit(0);

const photos: AnimalPhoto[] = existsSync(PHOTOS_JSON) ? JSON.parse(readFileSync(PHOTOS_JSON, "utf8")) : [];
const save = () => {
  photos.sort((a, b) => a.animal.localeCompare(b.animal) || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  writeFileSync(PHOTOS_JSON, JSON.stringify(photos, null, 1) + "\n");
};
const good = (id: string, kind: PhotoKind) => photos.filter((p) => p.animal === id && p.kind === kind && p.status !== "rejected" && p.checks.passed).length;

const todo = animals
  .filter((a) => !picked.size || picked.has(a.name.toLowerCase()) || picked.has(a.title.toLowerCase()))
  .filter((a) => good(a.id, "adult") < ADULT || good(a.id, "baby") < BABY)
  .slice(0, limit);
console.log(`${todo.length} animals need photos.`);

if (!dryRun) {
  mkdirSync(OUT_DIR, { recursive: true });
  console.log("Loading the face detector…");
  await loadFaceDetector();
}
// Every photo must also show its animal clearly, without its name (src/lib/guess/content.ts).
const content = dryRun ? null : await contentGate("animals", animals.map((a) => ({ id: a.id, name: a.name, aliases: a.aliases })));

const tally = { added: 0, failedChecks: 0, notFree: 0 };
for (const [n, a] of todo.entries()) {
  const x = extra.get(a.id)!;
  const need = { adult: ADULT - good(a.id, "adult"), baby: BABY - good(a.id, "baby") };
  console.log(`[${n + 1}/${todo.length}] ${a.name}: needs ${need.adult > 0 ? `${need.adult} adult ` : ""}${need.baby > 0 ? `${need.baby} baby` : ""}`);
  let candidates: Candidate[];
  try {
    candidates = await candidatesFor(a, x, need.adult, need.baby);
  } catch (e) {
    console.log(`    Commons search failed (${(e as Error).message.slice(0, 80)}); try again later`);
    continue;
  }
  const tried = new Set(photos.filter((p) => p.animal === a.id).map((p) => p.file));
  const fresh = candidates.filter((c) => !tried.has(c.file));
  if (dryRun) {
    for (const kind of ["adult", "baby"] as const) console.log(`    ${kind}: ${fresh.filter((c) => c.kind === kind).slice(0, 6).map((c) => `${c.file} (${c.why})`).join(" · ") || "(none found)"}`);
    continue;
  }
  const details = await fileInfo(fresh.map((c) => c.file));
  for (const kind of ["adult", "baby"] as const) {
    let left = need[kind];
    for (const c of fresh.filter((f) => f.kind === kind)) {
      if (left <= 0) break;
      const d = details.get(c.file);
      if (!d) {
        tally.notFree++;
        continue;
      }
      try {
        const s = await store(d.thumb);
        if (photos.some((p) => p.id === s.id)) continue;
        const result = await content!(s.path, a.id, await checks(s.path));
        photos.push({
          id: s.id,
          animal: a.id,
          kind,
          image: s.image,
          file: c.file,
          credit: d.credit,
          width: s.width,
          height: s.height,
          focus: await focusOf(s.path),
          checks: result,
          status: "unreviewed",
        });
        if (result.passed) {
          left--;
          tally.added++;
        } else {
          tally.failedChecks++;
          // Failed photos stay listed (so they aren't fetched again) but their file isn't needed.
          if (existsSync(s.path)) unlinkSync(s.path);
        }
        await sleep(400);
      } catch (e) {
        console.log(`    couldn't fetch ${c.file}: ${(e as Error).message.slice(0, 80)}`);
      }
    }
    if (left > 0 && kind === "adult") console.log(`    ${left} adult photo${left === 1 ? "" : "s"} short`);
  }
  save();
}

if (!dryRun) save();
closeContentModels();
console.log(`\nDone: ${tally.added} photos added, ${tally.failedChecks} failed the checks, ${tally.notFree} not freely licensed.`);
const playable = photos.filter((p) => p.checks.passed && p.status !== "rejected");
console.log(`${playable.length} playable photos for ${new Set(playable.map((p) => p.animal)).size} of ${animals.length} animals in ${PHOTOS_JSON}.`);
