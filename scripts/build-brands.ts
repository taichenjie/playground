/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped Commons API responses */
/*
 * Builds the Guess the Brand clues from src/features/brand/brands.json (made
 * by `npm run brands:import`):
 *
 *   Logos: the brand's or team's logo file on Wikimedia Commons (Wikidata
 *   P154), a crest or emblem over a wordmark. Commons only keeps logos that
 *   are freely licensed or too simple to copyright, so a club whose crest
 *   isn't there simply plays without one. Each is drawn flat on white and
 *   never changed beyond that.
 *
 *   Product photos (brands only, not teams): the brand's own Wikidata picture
 *   and photos from its Commons category whose file name names the brand,
 *   that aren't logos, shops, adverts or buildings, pass the photo checks
 *   and have nobody's face as the subject. Each gets a zoom focus point.
 *
 * Saved as WebP in public/brands/ (git-ignored; R2 at launch) with their
 * credits in src/features/brand/photos.json. Incremental: brands that already
 * have their clues are skipped. Wikimedia Commons limits cloud machines, so
 * run this on your own computer.
 *
 *   npm run brands                        every brand and team
 *   npm run brands -- --first 30          only the 30 best known (a quick sample)
 *   npm run brands -- --category cars     only these categories (comma-separated)
 *   npm run brands -- --products          also fetch product photos (they don't play)
 *   npm run brands -- --dry-run           list what it would fetch
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import type { BrandPhoto, ImportedBrand } from "../src/features/brand/library.ts";
import { pickLogo } from "../src/features/brand/logic.ts";
import { SETUPS } from "../src/features/guess/setups.ts";
import { pickFocus } from "../src/features/object/focus.ts";
import { PHOTO_RULES, checkPhoto } from "../src/lib/guess/quality.ts";
import { IMPORT_FILE } from "./brand-catalog.ts";
import { loadFaceDetector, measureFace } from "./lib/face-detector.ts";
import { measure } from "./lib/photo-metrics.ts";
import { contentGate, closeContentModels } from "./lib/content-gate.ts";
import { FREE, chunks, get, sleep, strip } from "./lib/wikimedia.ts";

const OUT_JSON = "src/features/brand/photos.json";
const OUT_DIR = "public/brands";
/** Commons serves thumbnails at standard widths; SVG logos come back as PNG. */
const THUMB = 960;
const STORED = 960;
/** Logos: drawn inside a LOGO × LOGO white square. */
const LOGO = 640;
/** Product photos per brand. */
const PER_BRAND = 3;
const ZOOM = SETUPS.brand.clue.zoom?.from ?? 4;

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
// Only blank logos play (cj, December 2026), so product photos download only with --products.
const logosOnly = !args.includes("--products");
const first = Number(arg("--first")) || Infinity;
const categories = arg("--category")?.split(",");

/** File names that aren't a clear photo of the product itself. */
const NOT_A_PRODUCT =
  /\b(logo|logos|logotype|wordmark|icon|svg|emblem|crest|badge|symbol|sign|signage|store|shop|shops|storefront|outlet|branch|restaurant|cafe|headquarters|hq|office|offices|building|tower|factory|plant|warehouse|stadium|arena|advert|advertisement|ad|ads|billboard|poster|truck|lorry|van|founder|ceo|portrait|team|staff|employees|map|chart|graph|screenshot|diagram|stock|share|certificate|museum|exhibition|event|launch|conference|parade)\b/i;
const BITMAP = /\.(jpe?g|png|webp|tiff?)$/i;

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
/** Whether a file's name mentions the brand by one of its names. */
const namesFile = (b: ImportedBrand, file: string) => {
  const title = ` ${fold(file.replace(/\.[a-z]+$/i, ""))} `;
  return [b.name, ...b.aliases].some((n) => {
    const w = fold(n);
    return w.length >= 3 && title.includes(` ${w} `);
  });
};

async function categoryFiles(category: string, limit: number): Promise<string[]> {
  const res = await get(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=categorymembers&cmtype=file&cmlimit=${limit}&cmtitle=${encodeURIComponent(`Category:${category}`)}`,
  );
  const data: any = await res.json();
  await sleep(500);
  return (data.query?.categorymembers ?? []).map((m: any) => String(m.title).replace(/^File:/, ""));
}

type FileInfo = { thumb: string; credit: BrandPhoto["credit"] } | null;

/** Licence, author and a thumbnail URL for up to 50 files per request. Non-free files come back null. */
async function fileInfo(files: string[]): Promise<Map<string, FileInfo>> {
  const out = new Map<string, FileInfo>();
  for (const batch of chunks(files, 50)) {
    const res = await get(
      "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=" +
        THUMB +
        "&titles=" +
        encodeURIComponent(batch.map((f) => `File:${f}`).join("|")),
    );
    const data: any = await res.json();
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

const download = async (url: string) => Buffer.from(await (await get(url, {}, "image/*")).arrayBuffer());

function save(data: Buffer) {
  const id = createHash("sha256").update(data).digest("hex").slice(0, 10);
  const image = `brands/${id}.webp`;
  const path = join("public", image);
  writeFileSync(path, data);
  return { id, image, path };
}

/** A logo drawn flat on white, centred in a square. */
async function storeLogo(thumb: string) {
  const raw = await download(thumb);
  const inner = Math.round(LOGO * 0.8);
  const fitted = await sharp(raw).flatten({ background: "#ffffff" }).resize(inner, inner, { fit: "inside" }).toBuffer();
  const data = await sharp({ create: { width: LOGO, height: LOGO, channels: 3, background: "#ffffff" } })
    .composite([{ input: fitted, gravity: "centre" }])
    .webp({ quality: 85 })
    .toBuffer();
  return { ...save(data), width: LOGO, height: LOGO };
}

/** A product photo, longest side STORED, with its zoom focus point. */
async function storeProduct(thumb: string) {
  const raw = await download(thumb);
  const { data, info } = await sharp(raw).rotate().flatten({ background: "#ffffff" }).resize(STORED, STORED, { fit: "inside", withoutEnlargement: true }).webp({ quality: 74 }).toBuffer({ resolveWithObject: true });
  const gw = 64;
  const gh = Math.max(8, Math.round((gw * info.height) / info.width));
  const edges = await sharp(data).greyscale().resize(gw, gh, { fit: "fill" }).convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 }).raw().toBuffer();
  const detail = Array.from(edges, (v) => Math.abs(v - 128));
  return { ...save(data), width: info.width, height: info.height, focus: pickFocus(detail, gw, gh, ZOOM) };
}

async function productChecks(path: string): Promise<BrandPhoto["checks"]> {
  const failures = [...checkPhoto(await measure(path), PHOTO_RULES).failures];
  const face = await measureFace(path);
  if (face.count > 0 && (face.size ?? Math.sqrt(face.area)) >= 0.12) failures.push("a person is the subject");
  return { passed: failures.length === 0, failures };
}

/* ---------- Main ---------- */

const brands: ImportedBrand[] = JSON.parse(readFileSync(IMPORT_FILE, "utf8"));
const photos: BrandPhoto[] = existsSync(OUT_JSON) ? JSON.parse(readFileSync(OUT_JSON, "utf8")) : [];
const write = () => {
  photos.sort((a, b) => a.brand.localeCompare(b.brand) || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  writeFileSync(OUT_JSON, photos.length ? `${photos.map((p, i) => (i ? " " : "[") + JSON.stringify(p)).join(",\n")}\n]\n` : "[]\n");
};
const good = (b: ImportedBrand, kind: BrandPhoto["kind"]) => photos.filter((p) => p.brand === b.qid && p.kind === kind && p.status !== "rejected" && p.checks.passed).length;

const list = brands
  .filter((b) => !categories || b.categories.some((c) => categories.includes(c)))
  .sort((a, b) => b.fame - a.fame)
  .slice(0, first);
console.log(`${list.length} brands and teams to fill (of ${brands.length}).`);
if (!dryRun) {
  mkdirSync(OUT_DIR, { recursive: true });
  if (!logosOnly) await loadFaceDetector();
}
// Product photos must also show a product, not a booth or shop sign with the name (src/lib/guess/content.ts).
const content = dryRun || logosOnly ? null : await contentGate("brands", brands.map((x) => ({ id: x.qid, name: x.name, aliases: x.aliases })));

const tally = { logos: 0, products: 0, failed: 0, notFree: 0 };
for (const [n, b] of list.entries()) {
  const tried = new Set(photos.filter((p) => p.brand === b.qid).map((p) => p.file));

  // The logo.
  const logo = good(b, "logo") ? null : pickLogo(b.logos.filter((f) => !tried.has(f)));
  // Product photos, brands only: a team's "product" would be players.
  let products: string[] = [];
  const need = b.league || logosOnly ? 0 : PER_BRAND - good(b, "product");
  if (need > 0) {
    const pool = [...b.images];
    try {
      if (b.commons) pool.push(...(await categoryFiles(b.commons, 60)));
    } catch (e) {
      console.log(`    Commons category failed (${(e as Error).message.slice(0, 60)})`);
    }
    const own = new Set(b.images);
    products = [...new Set(pool)].filter((f) => BITMAP.test(f) && !tried.has(f) && !NOT_A_PRODUCT.test(f.replace(/[_.()-]/g, " ")) && (own.has(f) || namesFile(b, f)));
  }
  if (!logo && !products.length) continue;
  console.log(`[${n + 1}/${list.length}] ${b.name}: ${logo ? "logo, " : ""}${products.length} product candidates`);
  if (dryRun) continue;

  const info = await fileInfo([...(logo ? [logo] : []), ...products.slice(0, need * 4)]);
  if (logo) {
    const d = info.get(logo);
    if (!d) tally.notFree++;
    else {
      try {
        const s = await storeLogo(d.thumb);
        photos.push({ id: s.id, brand: b.qid, kind: "logo", image: s.image, file: logo, credit: d.credit, width: s.width, height: s.height, checks: { passed: true, failures: [] }, status: "unreviewed" });
        tally.logos++;
      } catch (e) {
        console.log(`    couldn't fetch the logo: ${(e as Error).message}`);
      }
    }
  }
  let left = need;
  for (const file of products) {
    if (left <= 0) break;
    const d = info.get(file);
    if (d === undefined) continue;
    if (!d) {
      tally.notFree++;
      continue;
    }
    try {
      const s = await storeProduct(d.thumb);
      if (photos.some((p) => p.id === s.id)) continue;
      const checks = await content!(s.path, b.qid, await productChecks(s.path));
      photos.push({ id: s.id, brand: b.qid, kind: "product", image: s.image, file, credit: d.credit, width: s.width, height: s.height, focus: s.focus, checks, status: "unreviewed" });
      if (checks.passed) {
        left--;
        tally.products++;
      } else {
        tally.failed++;
        if (existsSync(s.path)) unlinkSync(s.path);
      }
      await sleep(400);
    } catch (e) {
      console.log(`    couldn't fetch ${file}: ${(e as Error).message}`);
    }
  }
  write();
}

if (!dryRun) write();
closeContentModels();
console.log(`\nDone: ${tally.logos} logos and ${tally.products} product photos added, ${tally.failed} failed the checks, ${tally.notFree} not freely licensed.`);
const playable = new Set(photos.filter((p) => p.checks.passed && p.status !== "rejected").map((p) => p.brand));
console.log(`${playable.size} of ${brands.length} brands and teams can be played, in ${OUT_JSON}.`);
