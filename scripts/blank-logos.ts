/*
 * Blank logos (cj, December 2026): each brand logo with its lettering
 * erased, so players guess from the symbol, shape and colours. The text
 * reader finds the words; their letters are painted over with the colour
 * around them. A logo only plays blank when enough design is left and the
 * name can't be read any more; pure wordmarks stay out.
 *
 *   npm run logos:blank                 blank every logo not done yet
 *   npm run logos:blank -- --all        redo every logo (after changing the limits)
 *   npm run logos:blank -- --sheets     contact sheets of kept and dropped logos in data/content/
 *
 * Writes each blank logo next to the original in public/brands/ ("<id>-blank.webp")
 * and records it on the logo's entry in src/features/brand/photos.json:
 * `blank` (its storage key, only when it plays) and `design` (the measurements).
 * Options for testing on a copy: --list <photos.json> --photos <folder holding brands/…>.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { showsName } from "../src/lib/guess/content.ts";
import { BLANK_RULES, blankVerdict, type BlankDesign } from "../src/features/brand/blank.ts";
import { closeContentModels, readText } from "./lib/content-metrics.ts";

const args = process.argv.slice(2);
const opt = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const listFile = opt("--list") ?? "src/features/brand/photos.json";
const photos = opt("--photos") ?? "public";
const out = opt("--out") ?? photos;
const redo = args.includes("--all");

type Logo = { id: string; brand: string; kind: string; image: string; blank?: string; design?: BlankDesign };
const list = JSON.parse(readFileSync(listFile, "utf8")) as Logo[];
const brands = JSON.parse(readFileSync("src/features/brand/brands.json", "utf8")) as { qid: string; name: string; aliases: string[] }[];
const namesOf = new Map(brands.map((b) => [b.qid, [b.name, ...b.aliases]]));

const logos = list.filter((p) => p.kind === "logo" && existsSync(join(photos, p.image)) && (redo || !p.design));
console.log(`Blanking ${logos.length} logos…`);

/**
 * What is left after erasing: its share of the image, the share hugging the
 * erased words (their boxes grown by 40% of their height), and whether it is
 * one plain block (fills 85% of its bounding box, 85% of it in one colour).
 */
function leftover(px: Buffer, w: number, h: number, boxes: number[][][]) {
  const near = boxes.map((box) => {
    const xs = box.map((b) => b[0]), ys = box.map((b) => b[1]);
    const pad = 0.4 * (Math.max(...ys) - Math.min(...ys));
    return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
  });
  let ink = 0, hugging = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      if (765 - px[i] - px[i + 1] - px[i + 2] <= 60) continue;
      ink++;
      if (near.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d)) hugging++;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  // Share of the ink in its most common colour: near 1 for a single flat colour.
  const inkPx: number[][] = [];
  for (let i = 0; i < px.length; i += 3 * 7) if (765 - px[i] - px[i + 1] - px[i + 2] > 60) inkPx.push([px[i], px[i + 1], px[i + 2]]);
  const main = commonColour(inkPx);
  const flat = inkPx.length ? inkPx.filter((p) => Math.abs(p[0] - main[0]) + Math.abs(p[1] - main[1]) + Math.abs(p[2] - main[2]) < 60).length / inkPx.length : 0;
  const boxArea = ink ? (x1 - x0 + 1) * (y1 - y0 + 1) : 1;
  const fill = ink / boxArea;
  return {
    area: +(ink / (w * h)).toFixed(3),
    around: ink ? +(hugging / ink).toFixed(3) : 0,
    plain: ink > 0 && fill >= 0.85 && flat >= 0.85,
  };
}

/** The most common colour among some pixels, in buckets of 24 levels. */
function commonColour(px: number[][]): number[] {
  const counts = new Map<string, number[][]>();
  for (const p of px) {
    const k = p.map((v) => Math.floor(v / 24)).join(",");
    (counts.get(k) ?? counts.set(k, []).get(k)!).push(p);
  }
  const best = [...counts.values()].sort((a, b) => b.length - a.length)[0] ?? [[255, 255, 255]];
  return [0, 1, 2].map((c) => best.reduce((s, p) => s + p[c], 0) / best.length);
}

/** Erases the letters inside each word's box: pixels unlike the box's edge colour, plus a few pixels around them, take that colour. */
function erase(px: Buffer, w: number, h: number, boxes: number[][][]) {
  for (const box of boxes) {
    const xs = box.map((b) => b[0]);
    const ys = box.map((b) => b[1]);
    const x0 = Math.max(0, Math.min(...xs) - 5), x1 = Math.min(w, Math.max(...xs) + 5);
    const y0 = Math.max(0, Math.min(...ys) - 5), y1 = Math.min(h, Math.max(...ys) + 5);
    const at = (x: number, y: number) => [px[(y * w + x) * 3], px[(y * w + x) * 3 + 1], px[(y * w + x) * 3 + 2]];
    const border: number[][] = [];
    for (let x = x0; x < x1; x++) border.push(at(x, y0), at(x, y1 - 1));
    for (let y = y0; y < y1; y++) border.push(at(x0, y), at(x1 - 1, y));
    const bg = commonColour(border);
    const bw = x1 - x0, bh = y1 - y0;
    let mask = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++)
      for (let x = 0; x < bw; x++) {
        const p = at(x0 + x, y0 + y);
        if (Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]) > 40) mask[y * bw + x] = 1;
      }
    // Grow the mask 4 pixels so no anti-aliased outline is left behind.
    for (let r = 0; r < 4; r++) {
      const next = mask.slice();
      for (let y = 0; y < bh; y++)
        for (let x = 0; x < bw; x++)
          if (!mask[y * bw + x] && ((x > 0 && mask[y * bw + x - 1]) || (x < bw - 1 && mask[y * bw + x + 1]) || (y > 0 && mask[(y - 1) * bw + x]) || (y < bh - 1 && mask[(y + 1) * bw + x]))) next[y * bw + x] = 1;
      mask = next;
    }
    for (let y = 0; y < bh; y++)
      for (let x = 0; x < bw; x++)
        if (mask[y * bw + x]) {
          const i = ((y0 + y) * w + x0 + x) * 3;
          px[i] = bg[0];
          px[i + 1] = bg[1];
          px[i + 2] = bg[2];
        }
  }
}

const results: { logo: Logo; name: string; verdict: string[] }[] = [];
for (const [n, logo] of logos.entries()) {
  const src = join(photos, logo.image);
  const { data, info } = await sharp(src).flatten({ background: "#ffffff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const words = await readText(src);
  const px = Buffer.from(data);
  erase(px, w, h, words.map((t) => t.box));
  const blankKey = logo.image.replace(/\.webp$/, "-blank.webp");
  const blankPath = join(out, blankKey);
  mkdirSync(join(blankPath, ".."), { recursive: true });
  await sharp(px, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 90 }).toFile(blankPath);
  const left = await readText(blankPath);
  const design: BlankDesign = { words: words.length, ...leftover(px, w, h, words.map((t) => t.box)), readable: showsName(left, namesOf.get(logo.brand) ?? []) };
  const verdict = blankVerdict(design, BLANK_RULES, logo.brand);
  logo.design = design;
  if (verdict.length) delete logo.blank;
  else logo.blank = blankKey;
  results.push({ logo, name: namesOf.get(logo.brand)?.[0] ?? logo.brand, verdict });
  if ((n + 1) % 100 === 0) console.log(`  ${n + 1}/${logos.length}`);
}
closeContentModels();
writeFileSync(listFile, JSON.stringify(list, null, 1) + "\n");
const kept = results.filter((r) => !r.verdict.length);
console.log(`${kept.length} of ${results.length} logos play blank.`);

if (args.includes("--sheets")) {
  await sheet("logos-kept", kept);
  await sheet("logos-dropped", results.filter((r) => r.verdict.length));
}

/** Pairs of original and blank logo, with the verdict. */
async function sheet(name: string, rows: typeof results) {
  const CELL = 120, COLS = 6, LABEL = 30, W = CELL * 2 + 8;
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  mkdirSync(join("data", "content"), { recursive: true });
  for (let page = 0; page * 60 < rows.length; page++) {
    const batch = rows.slice(page * 60, page * 60 + 60);
    const tiles = await Promise.all(
      batch.map(async (r, i) => {
        const x = (i % COLS) * W, y = Math.floor(i / COLS) * (CELL + LABEL);
        const a = await sharp(join(photos, r.logo.image)).flatten({ background: "#ffffff" }).resize(CELL, CELL, { fit: "contain", background: "#ffffff" }).toBuffer();
        const b = await sharp(join(out, r.logo.image.replace(/\.webp$/, "-blank.webp"))).resize(CELL, CELL, { fit: "contain", background: "#ffffff" }).toBuffer();
        const d = r.logo.design!;
        const label = `<svg width="${W}" height="${LABEL}"><rect width="100%" height="100%" fill="#f3ede1"/><text x="3" y="12" font-size="11" font-family="sans-serif" font-weight="bold">${esc(r.name.slice(0, 30))}</text><text x="3" y="25" font-size="10" font-family="sans-serif">${esc(`${r.logo.brand} a${d.area} r${d.around} ${r.verdict.join("; ")}`.slice(0, 44))}</text></svg>`;
        return [
          { input: a, left: x, top: y },
          { input: b, left: x + CELL + 4, top: y },
          { input: Buffer.from(label), left: x, top: y + CELL },
        ];
      }),
    );
    const file = join("data", "content", `${name}-${page + 1}.png`);
    await sharp({ create: { width: COLS * W, height: Math.ceil(batch.length / COLS) * (CELL + LABEL), channels: 3, background: "#ffffff" } }).composite(tiles.flat()).png().toFile(file);
    console.log(`Wrote ${file}`);
  }
}
