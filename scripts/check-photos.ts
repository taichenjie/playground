/*
 * Automatic photo checks for the Guess library.
 *
 * Measures each photo (size, brightness, contrast, sharpness, and for
 * photos of people the face: how many, how clear, how big, cut off or not)
 * and records pass or fail in the Guess database. Photos that pass go into
 * play without anyone reviewing them; photos that fail stay out. Only a
 * person's rejection overrides the checks. Run it after `npm run faces`
 * adds photos: new photos don't play until they've been checked.
 *
 * To check the checks by eye, `node scripts/lib/contact-sheet.ts failed`
 * (or `passed 96`) writes contact sheets to data/sheets/, cropped the way
 * the game shows each photo.
 *
 *   npm run photos:check            check photos not checked yet
 *   npm run photos:check -- --all   re-measure everything (after changing the rules)
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openDb, setQuality } from "../src/lib/guess/db.ts";
import { PEOPLE_RULES, checkPhoto, type PhotoMetrics } from "../src/lib/guess/quality.ts";
import { SECTION, syncFaces, type StoredFace } from "../src/features/whos-that/library.ts";
import { loadFaceDetector, measureFace } from "./lib/face-detector.ts";
import { measure } from "./lib/photo-metrics.ts";

const all = process.argv.includes("--all");
const db = openDb(process.env.GUESS_DB_PATH ?? join("data", "guess.db"));
const faces = JSON.parse(readFileSync("src/features/whos-that/faces.json", "utf8")) as StoredFace[];
syncFaces(db, faces, false, JSON.parse(readFileSync("src/features/guess/views.json", "utf8")));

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

const tally = { passed: 0, failed: 0, pending: 0, missingFile: 0 };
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
  if ((i + 1) % 100 === 0) console.log(`  ${i + 1}/${todo.length} checked`);
}

console.log(`\nChecked ${todo.length} photos: ${tally.passed} passed, ${tally.failed} failed, ${tally.pending} waiting on the face check.`);
if (tally.missingFile) console.log(`${tally.missingFile} photo files not found locally (run npm run faces).`);
if (reasons.size) console.log(`Reasons: ${[...reasons].map(([k, n]) => `${k} ×${n}`).join(", ")}`);
