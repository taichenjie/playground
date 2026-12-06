/*
 * Exports the playable Guess library for the Cloudflare build:
 * cloudflare/guess-library.json, which ships inside the Worker
 * (cloudflare/worker.ts), so the live site needs no database to pick rounds.
 *
 * Run on the laptop, where data/guess.db holds the automatic photo checks:
 *   npm run library
 * `npm run cf:preview` and `npm run cf:deploy` run it first by themselves.
 * Only photos that passed the checks or a person's review go in, and (when
 * .env.local has the R2 settings) only photos already uploaded to R2, so the
 * live site never shows a photo that isn't there yet. Pass --skip-r2 to
 * leave that check out.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { librarySnapshot } from "../src/features/guess/source.ts";
import { existingKeys, r2 } from "./lib/r2.ts";

const OUT = join("cloudflare", "guess-library.json");

const snapshot = librarySnapshot();

// Leave out photos that aren't on R2 yet (a download still running, or `npm run faces:upload` not run since).
const bucket = process.argv.includes("--skip-r2") ? null : r2();
if (!bucket) console.log("Skipping the R2 check (--skip-r2).");
else if ("missing" in bucket) console.warn(`Not checking R2 (missing in .env.local: ${bucket.missing.join(", ")}): photos not uploaded yet would show black on the live site.`);
else {
  const uploaded = await existingKeys(bucket.client, bucket.bucket);
  for (const [name, s] of Object.entries(snapshot.sections)) {
    const before = s.clues.length;
    s.clues = s.clues.filter((c) => uploaded.has(c.media));
    if (s.clues.length < before) console.log(`${name}: left out ${before - s.clues.length} photos not on R2 yet (run \`npm run faces:upload\`).`);
  }
}
const text = JSON.stringify(snapshot);
mkdirSync("cloudflare", { recursive: true });
writeFileSync(OUT, text);

for (const [name, s] of Object.entries(snapshot.sections)) console.log(`${name.padEnd(10)} ${String(s.answers.length).padStart(6)} answers ${String(s.clues.length).padStart(6)} playable photos`);
console.log(`Wrote ${OUT} (${(text.length / 1024 / 1024).toFixed(1)} MB).`);
if (!Object.values(snapshot.sections).some((s) => s.clues.length)) {
  console.error("No playable photos: run the photo scripts and `npm run photos:check` first.");
  process.exitCode = 1;
}
