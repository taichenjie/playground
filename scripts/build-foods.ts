/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped Commons API responses */
/*
 * Builds the Guess the Food photo set.
 *
 * For each food in src/features/food/foods.json (made by `npm run foods:import`)
 * it takes the food's own picture on Wikidata, then photos from its Commons
 * category, until it has PER_FOOD photos. Each photo is kept only if:
 *   - its licence allows reuse with credit (Creative Commons, public domain…)
 *   - it is the food's own Wikidata picture, or its file name names the food
 *   - its file name doesn't say it's a drawing, map, logo, menu, package or a plant in the field
 *   - it passes the automatic photo checks (size, focus, light), and
 *   - no person's face is the subject (no portraits of cooks or diners).
 * It's saved as a compressed WebP in public/foods/ under a neutral name, and
 * photos.json records its credit and the file it came from.
 *
 * Incremental and polite: one request at a time, batched lookups, and foods
 * that already have enough photos are skipped on later runs. Wikimedia
 * Commons limits cloud machines, so run this on your own computer.
 *
 *   npm run foods                          every food, filling what's missing
 *   npm run foods -- --first 20            only the 20 best-known foods (a quick sample)
 *   npm run foods -- --category noodles    only these categories (comma-separated)
 *   npm run foods -- Q11425 Q8492          only these foods (Wikidata ids)
 *   npm run foods -- --dry-run             list what it would fetch, download nothing
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import type { FoodPhoto, ImportedFood } from "../src/features/food/library.ts";
import { PHOTO_RULES, checkPhoto } from "../src/lib/guess/quality.ts";
import { loadFaceDetector, measureFace } from "./lib/face-detector.ts";
import { measure } from "./lib/photo-metrics.ts";
import { contentGate, closeContentModels } from "./lib/content-gate.ts";
import { IMPORT_FILE } from "./food-catalog.ts";

const OUT_JSON = "src/features/food/photos.json";
const OUT_DIR = "public/foods";
/** Wikimedia only serves thumbnails at standard widths (250, 330, 500, 960 …). */
const THUMB = 960;
/** Longest side of the stored WebP. */
const STORED = 720;
/** Photos to aim for per food (the plan: 3 to 5). */
const PER_FOOD = 4;
const UA = "PlaygroundFoodBuilder/0.1 (offline build script)";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const first = Number(arg("--first")) || Infinity;
const categories = arg("--category")?.split(",");
const picked = new Set(args.filter((a) => /^Q\d+$/.test(a)));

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
const getJSON = async (url: string): Promise<any> => (await get(url)).json();

const strip = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();
/** Licences that allow reuse with credit: Creative Commons (CC0, BY, BY-SA), public domain and government open licences. */
const FREE = /^(cc0|public domain|pd\b|pd-|cc[ -]by|ogl|godl|kogl type 1$|attribution$)/i;

/** Words in a file name that mean it isn't a clear photo of the food itself. */
const NOT_A_PHOTO =
  /\b(map|karte|logo|label|labels|etiquette|package|packaging|packet|wrapper|box|can|tin|bottle label|menu|sign|poster|advert|advertisement|stamp|coin|banknote|drawing|illustration|painting|engraving|lithograph|botanical|herbarium|diagram|chart|svg|icon|emoji|cartoon|recipe card|collage|montage|museum|statue|sculpture|plant|tree|flower|blossom|leaves|field|farm|plantation|orchard|harvest|market|supermarket|shelf|shelves|aisle|restaurant|shop|store|factory|festival|parade|portrait|newspaper|ad|ads|chair|sand|book|cover|page|scan|text|handwriting)\b/i;
const BITMAP = /\.(jpe?g|png|webp|tiff?)$/i;

/** Whether a file's name mentions the food by one of its names ("Pad thai in Bangkok.jpg"). */
function namesFile(f: ImportedFood, file: string) {
  const title = ` ${normalizeWords(file.replace(/\.[a-z]+$/i, ""))} `;
  return [f.name, ...f.aliases].some((n) => {
    const w = normalizeWords(n);
    return w.length >= 3 && title.includes(` ${w} `);
  });
}
const normalizeWords = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Files in a Commons category (not its subcategories), up to `limit`. */
async function categoryFiles(category: string, limit: number): Promise<string[]> {
  const data = await getJSON(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=categorymembers&cmtype=file&cmlimit=${limit}&cmtitle=${encodeURIComponent(`Category:${category}`)}`,
  );
  await sleep(500);
  return (data.query?.categorymembers ?? []).map((m: any) => String(m.title).replace(/^File:/, ""));
}

type FileInfo = { thumb: string; credit: FoodPhoto["credit"] } | null;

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

/** Downloads one file and stores it as WebP, longest side STORED. */
async function store(thumb: string) {
  const raw = Buffer.from(await (await get(thumb, "image/*")).arrayBuffer());
  const { data, info } = await sharp(raw).rotate().resize(STORED, STORED, { fit: "inside", withoutEnlargement: true }).webp({ quality: 72 }).toBuffer({ resolveWithObject: true });
  const id = createHash("sha256").update(data).digest("hex").slice(0, 10);
  const image = `foods/${id}.webp`;
  const path = join("public", image);
  writeFileSync(path, data);
  return { id, image, path, width: info.width, height: info.height };
}

/** The photo checks, plus: nobody's face may be the subject. */
async function checks(path: string): Promise<FoodPhoto["checks"]> {
  const verdict = checkPhoto(await measure(path), PHOTO_RULES);
  const failures = [...verdict.failures];
  const face = await measureFace(path);
  const size = face.size ?? Math.sqrt(face.area);
  if (face.count > 0 && size >= 0.12) failures.push("a person is the subject");
  return { passed: failures.length === 0, failures };
}

/* ---------- Main ---------- */

const foods: ImportedFood[] = JSON.parse(readFileSync(IMPORT_FILE, "utf8"));
const photos: FoodPhoto[] = existsSync(OUT_JSON) ? JSON.parse(readFileSync(OUT_JSON, "utf8")) : [];
const save = () => {
  photos.sort((a, b) => a.food.localeCompare(b.food) || a.id.localeCompare(b.id));
  writeFileSync(OUT_JSON, photos.length ? `${photos.map((p, i) => (i ? " " : "[") + JSON.stringify(p)).join(",\n")}\n]\n` : "[]\n");
};

const list = [...foods]
  .filter((f) => (!picked.size || picked.has(f.qid)) && (!categories || categories.includes(f.category)))
  .sort((a, b) => b.fame - a.fame || a.qid.localeCompare(b.qid))
  .slice(0, first);
console.log(`${list.length} foods to fill (of ${foods.length}).`);

if (!dryRun) {
  mkdirSync(OUT_DIR, { recursive: true });
  console.log("Loading the face detector…");
  await loadFaceDetector();
}
// Every photo must also show its food clearly, without its name (src/lib/guess/content.ts).
const content = dryRun ? null : await contentGate("foods", foods.map((x) => ({ id: x.qid, name: x.name, aliases: x.aliases })));

const tally = { added: 0, failedChecks: 0, notFree: 0, short: 0 };
for (const [n, f] of list.entries()) {
  const have = photos.filter((p) => p.food === f.qid && p.status !== "rejected" && p.checks.passed).length;
  if (have >= PER_FOOD) continue;
  const tried = new Set(photos.filter((p) => p.food === f.qid).map((p) => p.file));

  let candidates = f.images.filter((x) => BITMAP.test(x));
  try {
    if (f.commons && candidates.length < PER_FOOD * 3) candidates.push(...(await categoryFiles(f.commons, 40)));
  } catch (e) {
    console.log(`    Commons category failed (${(e as Error).message.slice(0, 60)})`);
  }
  // The food's own picture always counts; from its category, only files whose name says what they show.
  const own = new Set(f.images);
  candidates = [...new Set(candidates)].filter(
    (x) => BITMAP.test(x) && !NOT_A_PHOTO.test(x.replace(/[_.-]/g, " ")) && !tried.has(x) && (own.has(x) || namesFile(f, x)),
  );
  console.log(`[${n + 1}/${list.length}] ${f.name}: has ${have}, ${candidates.length} candidates`);
  if (dryRun) {
    for (const c of candidates.slice(0, PER_FOOD - have)) console.log(`    ${c}`);
    continue;
  }

  let need = PER_FOOD - have;
  const details = await fileInfo(candidates.slice(0, (PER_FOOD - have) * 4));
  for (const file of candidates) {
    if (need <= 0) break;
    const d = details.get(file);
    if (d === undefined) continue;
    if (!d) {
      tally.notFree++;
      continue;
    }
    try {
      const s = await store(d.thumb);
      if (photos.some((p) => p.id === s.id)) continue;
      const result = await content!(s.path, f.qid, await checks(s.path));
      photos.push({ id: s.id, food: f.qid, image: s.image, file, credit: d.credit, width: s.width, height: s.height, checks: result, status: "unreviewed" });
      if (result.passed) {
        need--;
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
  if (need > 0) {
    tally.short++;
    console.log(`    ${need} short`);
  }
  save();
}

if (!dryRun) save();
closeContentModels();
console.log(`\nDone: ${tally.added} photos added, ${tally.failedChecks} failed the checks, ${tally.notFree} not freely licensed, ${tally.short} foods still short.`);
const playable = new Set(photos.filter((p) => p.checks.passed && p.status !== "rejected").map((p) => p.food));
console.log(`${playable.size} of ${foods.length} foods have a playable photo, in ${OUT_JSON}.`);
