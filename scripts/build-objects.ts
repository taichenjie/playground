/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped Wikipedia/Wikidata/Commons API responses */
/*
 * Builds the Guess the Object photo set.
 *
 * For each object in src/features/object/objects.ts it finds freely
 * licensed photos on Wikimedia Commons:
 *
 *   1. the English Wikipedia article (the object's `wiki` title) and its
 *      lead image
 *   2. the article's Wikidata item: its pictures (P18) and Commons category
 *   3. photos in that Commons category, when it still needs more
 *
 * Each photo is kept only if its licence allows reuse with credit, it's big
 * enough to zoom into, it passes the automatic photo checks and no person
 * fills the frame. It's saved as a compressed WebP in public/objects/ under
 * a neutral name (Commons file names give the answer away), with its focus
 * point (the detailed patch the zoom starts on, see focus.ts), and
 * photos.json records its credit. Titles that are missing or land on a
 * disambiguation page are listed at the end so objects.ts can be fixed.
 *
 * Commons limits how fast cloud machines may download, so the full run is
 * meant for a home connection. Incremental and polite: one request at a
 * time, batched lookups, and objects already full are skipped on later runs.
 *
 *   npm run objects                       every object, filling what's missing
 *   npm run objects -- kitchen tools      only these categories
 *   npm run objects -- --limit 20         only the first 20 objects still short
 *   npm run objects -- --dry-run          list what it would fetch, download nothing
 *   npm run objects -- --titles           only check every Wikipedia title in objects.ts
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { CATEGORIES } from "../src/features/object/categories.ts";
import { pickFocus } from "../src/features/object/focus.ts";
import type { ObjectPhoto } from "../src/features/object/library.ts";
import { OBJECTS, type GuessObject } from "../src/features/object/objects.ts";
import { SETUPS } from "../src/features/guess/setups.ts";
import { PHOTO_RULES, checkPhoto } from "../src/lib/guess/quality.ts";
import { loadFaceDetector, measureFace } from "./lib/face-detector.ts";
import { measure } from "./lib/photo-metrics.ts";
import { contentGate, closeContentModels } from "./lib/content-gate.ts";

const OUT_JSON = "src/features/object/photos.json";
const OUT_DIR = "public/objects";
/** Wikimedia serves thumbnails at standard widths; 1280 leaves room to zoom in. */
const THUMB = 1280;
const STORED = 1280;
/** Photos smaller than this on their short side are too soft once zoomed. */
const MIN_SIDE = 600;
/** Photos to aim for per object (cj: 2-3). */
const TARGET = 3;
const ZOOM = SETUPS.object.clue.zoom?.from ?? 4.5;
const UA = "PlaygroundObjectBuilder/0.1 (offline build script)";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const limitAt = args.indexOf("--limit");
const limit = limitAt >= 0 ? Number(args[limitAt + 1]) || Infinity : Infinity;
const cats = new Set(args.filter((a) => CATEGORIES.some((c) => c.id === a)));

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
const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const strip = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();
/** Licences that allow reuse with credit: Creative Commons (CC0, BY, BY-SA), public domain and government open licences. */
const FREE = /^(cc0|public domain|pd\b|pd-|cc[ -]by|ogl|godl|kogl type 1$|attribution$)/i;
/** File names that are drawings, diagrams or logos rather than photos. */
const NOT_A_PHOTO = /\b(logo|icon|diagram|drawing|schematic|schema|sketch|chart|map|plan|patent|blueprint|cartoon|clipart|clip art|svg|illustration|scheme|cross[- ]section|animation|symbol|emblem|coat of arms|flag)\b/i;
const IS_BITMAP = /\.(jpe?g|png|webp|tiff?)$/i;

/* ---------- Wikipedia and Wikidata ---------- */

type Article = { title: string; qid: string | null; lead: string | null; problem?: string };

/** The Wikipedia article for each title (following redirects): its Wikidata item and lead image. */
async function articles(titles: string[]): Promise<Map<string, Article>> {
  const out = new Map<string, Article>();
  for (const batch of chunks([...new Set(titles)], 50)) {
    const data = await getJSON(
      "https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageprops|pageimages&piprop=name&ppprop=wikibase_item|disambiguation&titles=" +
        encodeURIComponent(batch.join("|")),
    );
    await sleep(300);
    // asked title → final title, through normalisation and redirects
    const hop = new Map<string, string>();
    for (const n of [...(data.query?.normalized ?? []), ...(data.query?.redirects ?? [])]) hop.set(n.from, n.to);
    const final = (t: string) => {
      let x = t;
      for (let i = 0; i < 5 && hop.has(x); i++) x = hop.get(x)!;
      return x;
    };
    const pages = new Map<string, any>((Object.values(data.query?.pages ?? {}) as any[]).map((p) => [p.title, p]));
    for (const t of batch) {
      const page = pages.get(final(t));
      if (!page || "missing" in page) out.set(t, { title: t, qid: null, lead: null, problem: "no such article" });
      else if (page.pageprops && "disambiguation" in page.pageprops) out.set(t, { title: page.title, qid: null, lead: null, problem: "disambiguation page" });
      else out.set(t, { title: page.title, qid: page.pageprops?.wikibase_item ?? null, lead: page.pageimage ?? null });
    }
  }
  return out;
}

/** Each Wikidata item's pictures (P18) and Commons category (P373). */
async function items(qids: string[]): Promise<Map<string, { images: string[]; category: string | null }>> {
  const out = new Map<string, { images: string[]; category: string | null }>();
  for (const batch of chunks([...new Set(qids)], 50)) {
    const data = await getJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=${batch.join("|")}`);
    await sleep(300);
    for (const [id, e] of Object.entries(data.entities ?? {}) as [string, any][]) {
      const values = (p: string) => (e.claims?.[p] ?? []).map((c: any) => c.mainsnak?.datavalue?.value).filter((v: unknown) => typeof v === "string") as string[];
      out.set(id, { images: values("P18"), category: values("P373")[0] ?? null });
    }
  }
  return out;
}

/** Photo files in a Commons category (not its subcategories). */
async function categoryFiles(category: string, n: number): Promise<string[]> {
  try {
    const data = await getJSON(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=categorymembers&cmtype=file&cmlimit=${n}&cmtitle=${encodeURIComponent(`Category:${category}`)}`,
    );
    await sleep(300);
    return (data.query?.categorymembers ?? []).map((m: any) => String(m.title).replace(/^File:/, ""));
  } catch (e) {
    console.log(`    Commons category failed (${(e as Error).message.slice(0, 60)})`);
    return [];
  }
}

/* ---------- Commons file details, downloading and checking ---------- */

type FileInfo = { thumb: string; width: number; height: number; credit: ObjectPhoto["credit"] } | null;

/** Licence, author, size and a thumbnail URL for up to 50 files per request. Non-free files come back null. */
async function fileInfo(files: string[]): Promise<Map<string, FileInfo>> {
  const out = new Map<string, FileInfo>();
  for (const batch of chunks(files, 50)) {
    const data = await getJSON(
      "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=" +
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
      const info: FileInfo =
        !ii || nonFree || !FREE.test(license)
          ? null
          : {
              thumb: ii.thumburl ?? ii.url,
              width: ii.width ?? 0,
              height: ii.height ?? 0,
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

/** Downloads one file and stores it as WebP, longest side STORED, with its focus point. */
async function store(thumb: string) {
  const raw = Buffer.from(await (await get(thumb, "image/*")).arrayBuffer());
  const { data, info } = await sharp(raw).rotate().flatten({ background: "#ffffff" }).resize(STORED, STORED, { fit: "inside", withoutEnlargement: true }).webp({ quality: 74 }).toBuffer({ resolveWithObject: true });
  const id = createHash("sha256").update(data).digest("hex").slice(0, 10);
  const image = `objects/${id}.webp`;
  const path = join("public", image);
  writeFileSync(path, data);
  // Detail map: edge strength on a small greyscale copy.
  const gw = 64;
  const gh = Math.max(8, Math.round((gw * info.height) / info.width));
  const edges = await sharp(data)
    .greyscale()
    .resize(gw, gh, { fit: "fill" })
    .convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 })
    .raw()
    .toBuffer();
  const detail = Array.from(edges, (v) => Math.abs(v - 128));
  return { id, image, path, width: info.width, height: info.height, focus: pickFocus(detail, gw, gh, ZOOM) };
}

/** The photo checks, plus: nobody's face may be the subject. */
async function checks(path: string): Promise<ObjectPhoto["checks"]> {
  const verdict = checkPhoto(await measure(path), PHOTO_RULES);
  const failures = [...verdict.failures];
  const face = await measureFace(path);
  const size = face.size ?? Math.sqrt(face.area);
  if (face.count > 0 && size >= 0.15) failures.push("a person is the subject");
  return { passed: failures.length === 0, failures };
}

/* ---------- Main ---------- */

const photos: ObjectPhoto[] = existsSync(OUT_JSON) ? JSON.parse(readFileSync(OUT_JSON, "utf8")) : [];
const save = () => {
  photos.sort((a, b) => a.object.localeCompare(b.object) || a.id.localeCompare(b.id));
  writeFileSync(OUT_JSON, JSON.stringify(photos, null, 1) + "\n");
};
const have = (o: GuessObject) => photos.filter((p) => p.object === o.id && p.status !== "rejected" && p.checks.passed).length;

if (args.includes("--titles")) {
  const all = await articles(OBJECTS.map((o) => o.wiki));
  const bad = OBJECTS.flatMap((o) => (all.get(o.wiki)?.problem ? [`${o.id}: "${o.wiki}" is a ${all.get(o.wiki)!.problem}`] : []));
  const noImage = OBJECTS.filter((o) => !all.get(o.wiki)?.problem && !all.get(o.wiki)?.lead).map((o) => o.id);
  console.log(`${OBJECTS.length} objects, ${bad.length} bad titles${bad.length ? `:\n  ${bad.join("\n  ")}` : ""}`);
  console.log(`${noImage.length} articles without a lead image: ${noImage.join(", ")}`);
  process.exit(bad.length ? 1 : 0);
}

const list = OBJECTS.filter((o) => (!cats.size || o.categories.some((c) => cats.has(c))) && have(o) < TARGET).slice(0, limit);
console.log(`${list.length} objects need photos. Looking them up on Wikipedia…`);
const arts = await articles(list.map((o) => o.wiki));
const data = await items([...arts.values()].flatMap((a) => (a.qid ? [a.qid] : [])));
const problems: string[] = [];

if (!dryRun) {
  mkdirSync(OUT_DIR, { recursive: true });
  console.log("Loading the face detector…");
  await loadFaceDetector();
}
// Every photo must also show its object clearly, without its name (src/lib/guess/content.ts).
const content = dryRun ? null : await contentGate("objects", OBJECTS.map((x) => ({ id: x.id, name: x.name, aliases: x.aliases })));

const tally = { added: 0, failedChecks: 0, notFree: 0, tooSmall: 0 };
for (const [n, o] of list.entries()) {
  const art = arts.get(o.wiki);
  if (!art || art.problem) {
    problems.push(`${o.id}: "${o.wiki}" is a ${art?.problem ?? "missing article"}`);
    continue;
  }
  const item = art.qid ? data.get(art.qid) : undefined;
  const need = TARGET - have(o);
  const candidates = [...(art.lead ? [art.lead] : []), ...(item?.images ?? [])];
  if (item?.category && candidates.length < need * 3) candidates.push(...(await categoryFiles(item.category, 30)));
  const known = new Set(photos.filter((p) => p.object === o.id).map((p) => p.file));
  const fresh = [...new Set(candidates)].filter((f) => IS_BITMAP.test(f) && !NOT_A_PHOTO.test(f) && !known.has(f));
  console.log(`[${n + 1}/${list.length}] ${o.name}: needs ${need}, ${fresh.length} candidates${item?.category ? ` (Category:${item.category})` : ""}`);
  if (dryRun) {
    console.log(`    ${fresh.slice(0, need * 2).join(" · ") || "(none found)"}`);
    continue;
  }
  if (!fresh.length) {
    problems.push(`${o.id}: no photos found from "${art.title}"`);
    continue;
  }
  const details = await fileInfo(fresh);
  let left = need;
  for (const file of fresh) {
    if (left <= 0) break;
    const d = details.get(file);
    if (!d) {
      tally.notFree++;
      continue;
    }
    if (Math.min(d.width, d.height) < MIN_SIDE) {
      tally.tooSmall++;
      continue;
    }
    try {
      const s = await store(d.thumb);
      if (photos.some((p) => p.id === s.id)) continue;
      const result = await content!(s.path, o.id, await checks(s.path));
      photos.push({ id: s.id, object: o.id, image: s.image, file, credit: d.credit, width: s.width, height: s.height, focus: s.focus, checks: result, status: "unreviewed" });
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
      console.log(`    couldn't fetch ${file}: ${(e as Error).message}`);
    }
  }
  if (left > 0) console.log(`    ${left} short`);
  if (n % 10 === 9) save();
}

if (!dryRun) save();
closeContentModels();
console.log(
  `\nDone: ${tally.added} photos added, ${tally.failedChecks} failed the checks, ${tally.notFree} not freely licensed, ${tally.tooSmall} too small to zoom.`,
);
console.log(`${photos.filter((p) => p.checks.passed && p.status !== "rejected").length} playable photos for ${new Set(photos.map((p) => p.object)).size} objects in ${OUT_JSON}.`);
if (problems.length) console.log(`\nFix these in src/features/object/objects.ts (the @Wikipedia title):\n  ${problems.join("\n  ")}`);
