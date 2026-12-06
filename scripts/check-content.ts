/*
 * Content checks for a Guess section's photos (src/lib/guess/content.ts):
 * does each photo show its answer clearly, without the name written in it,
 * and is it more than a generic scene? Measures every playable photo once
 * (cached in data/content/<section>.json), then applies the section's
 * limits, so the limits can be changed and re-applied in seconds.
 *
 *   npm run photos:content -- animals              measure new photos, report
 *   npm run photos:content -- animals --sheets     also write contact sheets of failures and passes to data/content/
 *   npm run photos:content -- animals --apply      also mark failing photos in the section's photos.json
 *
 * Options for testing on a copy: --library <guess-library.json> --photos <folder holding animals/…>.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { CONTENT, checkContent, subjectShare, type ContentMetrics } from "../src/lib/guess/content.ts";
import type { LibrarySnapshot } from "../src/lib/guess/library.ts";
import { closeContentModels, measureContent, sectionPrompts } from "./lib/content-metrics.ts";

const args = process.argv.slice(2);
const opt = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const section = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--")) ?? "";
if (!CONTENT[section]) {
  console.error(`Pick a section: ${Object.keys(CONTENT).join(", ")}`);
  process.exit(1);
}
const photos = opt("--photos") ?? "public";
const libraryFile = opt("--library");
const lib: LibrarySnapshot = libraryFile
  ? JSON.parse(readFileSync(libraryFile, "utf8"))
  : (await import("../src/features/guess/source.ts")).librarySnapshot();
const whole = lib.sections[section];
// Logos have their own check (blank logos); this one is for photos.
const s = { ...whole, clues: whole.clues.filter((c) => c.kind !== "logo") };
const names = new Map(s.answers.map((a) => [a.id, [a.name, ...a.aliases]]));

mkdirSync(join("data", "content"), { recursive: true });
const cacheFile = join("data", "content", `${section}.json`);
const cache: Record<string, ContentMetrics> = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
const todo = s.clues.filter((c) => !cache[c.media] && existsSync(join(photos, c.media)));
if (todo.length) {
  console.log(`Measuring ${todo.length} photos (${Object.keys(cache).length} already measured)…`);
  const prompts = await sectionPrompts(section, s.answers);
  const t0 = Date.now();
  for (const [i, c] of todo.entries()) {
    try {
      cache[c.media] = await measureContent(join(photos, c.media), c.answerId, prompts);
    } catch (e) {
      console.log(`  ${c.media}: ${(e as Error).message.slice(0, 80)}`);
    }
    if ((i + 1) % 200 === 0 || i === todo.length - 1) {
      writeFileSync(cacheFile, JSON.stringify(cache));
      console.log(`  ${i + 1}/${todo.length} (${Math.round((Date.now() - t0) / (i + 1))} ms each)`);
    }
  }
}

closeContentModels();
const rules = CONTENT[section].rules;
const verdicts = s.clues
  .filter((c) => cache[c.media])
  .map((c) => ({ c, name: names.get(c.answerId)?.[0] ?? c.answerId, failures: checkContent(cache[c.media], names.get(c.answerId) ?? [], rules, CONTENT[section].scenes) }));
const failed = verdicts.filter((v) => v.failures.length);
const reasons = new Map<string, number>();
for (const v of failed) for (const f of v.failures) reasons.set(f.replace(/\s*\(.*\)/, ""), (reasons.get(f.replace(/\s*\(.*\)/, "")) ?? 0) + 1);
const answersLeft = new Set(verdicts.filter((v) => !v.failures.length).map((v) => v.c.answerId));
console.log(`${section}: ${verdicts.length} photos checked, ${failed.length} fail (${[...reasons].map(([k, n]) => `${k} ×${n}`).join(", ")}).`);
console.log(`Answers with at least one passing photo: ${answersLeft.size} of ${new Set(verdicts.map((v) => v.c.answerId)).size}.`);

if (args.includes("--sheets")) {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(xs: T[], n: number) => xs.map((x) => ({ x, k: rand() })).sort((a, b) => a.k - b.k).slice(0, n).map((y) => y.x);
  await sheet(`${section}-failed`, pick(failed, 96));
  await sheet(`${section}-passed`, pick(verdicts.filter((v) => !v.failures.length), 48));
}

if (args.includes("--apply")) {
  const file = `src/features/${{ animals: "animal", foods: "food", objects: "object", brands: "brand" }[section]}/photos.json`;
  const list = JSON.parse(readFileSync(file, "utf8")) as { image: string; checks: { passed: boolean; failures: string[] } }[];
  const bad = new Map(failed.map((v) => [v.c.media, v.failures]));
  let n = 0;
  for (const p of list) {
    const f = bad.get(p.image);
    if (!f) continue;
    p.checks = { passed: false, failures: [...p.checks.failures.filter((x) => !x.startsWith("content: ")), ...f.map((x) => `content: ${x}`)] };
    n++;
  }
  writeFileSync(file, JSON.stringify(list, null, 1) + "\n");
  console.log(`Marked ${n} photos as failing in ${file}.`);
}

/** A contact sheet: each photo with its answer and why it failed. */
async function sheet(name: string, rows: typeof verdicts) {
  const CELL = 180, COLS = 8, LABEL = 40;
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  for (let page = 0; page * 48 < rows.length; page++) {
    const batch = rows.slice(page * 48, page * 48 + 48);
    const tiles = await Promise.all(
      batch.map(async (v, i) => {
        const img = await sharp(join(photos, v.c.media)).resize(CELL, CELL, { fit: "cover" }).toBuffer();
        const m = cache[v.c.media];
        const label = `<svg width="${CELL}" height="${LABEL}"><rect width="100%" height="100%" fill="#f3ede1"/><text x="4" y="14" font-size="12" font-family="sans-serif" font-weight="bold">${esc(v.name.slice(0, 26))}</text><text x="4" y="30" font-size="10" font-family="sans-serif">${esc((v.failures.join("; ") || `rank ${m.rank}, subject ${subjectShare(m).share.toFixed(2)}`).slice(0, 38))}</text></svg>`;
        return [
          { input: img, left: (i % COLS) * CELL, top: Math.floor(i / COLS) * (CELL + LABEL) },
          { input: Buffer.from(label), left: (i % COLS) * CELL, top: Math.floor(i / COLS) * (CELL + LABEL) + CELL },
        ];
      }),
    );
    const out = join("data", "content", `${name}-${page + 1}.png`);
    await sharp({ create: { width: COLS * CELL, height: Math.ceil(batch.length / COLS) * (CELL + LABEL), channels: 3, background: "#ffffff" } }).composite(tiles.flat()).png().toFile(out);
    console.log(`Wrote ${out}`);
  }
}
