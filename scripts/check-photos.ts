/*
 * Automatic photo checks for the Guess library.
 *
 * Measures each photo (size, brightness, contrast, sharpness, and for
 * photos of people the face: how many, how clear, how big, cut off or not)
 * and records pass or fail in the
 * Guess database. Clues that pass go into play without anyone reviewing
 * them; clues that fail stay out. A person's approve/reject decision on the
 * review page always wins over these checks.
 *
 *   npm run photos:check            check photos not checked yet
 *   npm run photos:check -- --all   re-measure everything (after changing the rules)
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { openDb, setQuality } from "../src/lib/guess/db.ts";
import { PEOPLE_RULES, checkPhoto, type PhotoMetrics } from "../src/lib/guess/quality.ts";
import { SECTION, syncFaces, type StoredFace } from "../src/features/whos-that/library.ts";
import { loadFaceDetector, measureFace } from "./lib/face-detector.ts";

const all = process.argv.includes("--all");
const db = openDb(process.env.GUESS_DB_PATH ?? join("data", "guess.db"));
const faces = JSON.parse(readFileSync("src/features/whos-that/faces.json", "utf8")) as StoredFace[];
syncFaces(db, faces);

/** Size, exposure and sharpness of one image. */
async function measure(file: string): Promise<PhotoMetrics> {
  const meta = await sharp(file).metadata();
  const grey = sharp(file).greyscale().resize({ width: 384 });
  const stats = await grey.clone().stats();
  // Edge strength: variance of the Laplacian. Blurred photos have weak, even edges.
  const edges = await grey.clone().convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 }).raw().toBuffer();
  let mean = 0;
  for (const v of edges) mean += v;
  mean /= edges.length;
  let variance = 0;
  for (const v of edges) variance += (v - mean) ** 2;
  return {
    width: meta.width ?? 0,
    height: meta.height ?? 0,
    brightness: stats.channels[0].mean,
    contrast: stats.channels[0].stdev,
    sharpness: variance / edges.length,
  };
}

type Row = { id: string; media: string; status: string; quality: string };
const rows = db
  .prepare(
    `SELECT c.id, c.media, c.status, c.quality FROM clues c JOIN answers a ON a.id = c.answer_id
     WHERE a.section = ? AND a.status = 'active'`,
  )
  .all(SECTION) as Row[];
const todo = all ? rows : rows.filter((r) => r.quality === "{}");

console.log("Loading the face detector…");
await loadFaceDetector();

const tally = { passed: 0, failed: 0, pending: 0, missingFile: 0, reviewedButFailing: [] as string[] };
const reasons = new Map<string, number>();
for (const [i, r] of todo.entries()) {
  let metrics: PhotoMetrics;
  try {
    metrics = await measure(join("public", r.media));
    metrics.face = await measureFace(join("public", r.media));
  } catch {
    tally.missingFile++;
    continue;
  }
  const verdict = checkPhoto(metrics, PEOPLE_RULES);
  setQuality(db, r.id, { ...metrics, ...verdict, checkedAt: new Date().toISOString() }, verdict.passed);
  if (verdict.passed) tally.passed++;
  else if (verdict.failures.length) tally.failed++;
  else tally.pending++;
  for (const f of verdict.failures) reasons.set(f.replace(/\(.*\)/, "").trim(), (reasons.get(f.replace(/\(.*\)/, "").trim()) ?? 0) + 1);
  if (r.status === "approved" && verdict.failures.length) tally.reviewedButFailing.push(`${r.media}: ${verdict.failures.join(", ")}`);
  if ((i + 1) % 100 === 0) console.log(`  ${i + 1}/${todo.length} checked`);
}

console.log(`\nChecked ${todo.length} photos: ${tally.passed} passed, ${tally.failed} failed, ${tally.pending} waiting on the face check.`);
if (tally.missingFile) console.log(`${tally.missingFile} photo files not found locally (run npm run faces).`);
if (reasons.size) console.log(`Reasons: ${[...reasons].map(([k, n]) => `${k} ×${n}`).join(", ")}`);
if (tally.reviewedButFailing.length) {
  console.log(`\n${tally.reviewedButFailing.length} photos a person approved fail a check (they stay in play; the person's call wins):`);
  for (const line of tally.reviewedButFailing.slice(0, 30)) console.log(`  ${line}`);
}
