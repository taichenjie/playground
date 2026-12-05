/*
 * Exports the playable Guess library for the Cloudflare build:
 * cloudflare/guess-library.json, which ships inside the Worker
 * (cloudflare/worker.ts), so the live site needs no database to pick rounds.
 *
 * Run on the laptop, where data/guess.db holds the automatic photo checks:
 *   npm run library
 * `npm run cf:preview` and `npm run cf:deploy` run it first by themselves.
 * Only photos that passed the checks or a person's review go in.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { librarySnapshot } from "../src/features/guess/source.ts";

const OUT = join("cloudflare", "guess-library.json");

const snapshot = librarySnapshot();
const text = JSON.stringify(snapshot);
mkdirSync("cloudflare", { recursive: true });
writeFileSync(OUT, text);

for (const [name, s] of Object.entries(snapshot.sections)) console.log(`${name.padEnd(10)} ${String(s.answers.length).padStart(6)} answers ${String(s.clues.length).padStart(6)} playable photos`);
console.log(`Wrote ${OUT} (${(text.length / 1024 / 1024).toFixed(1)} MB).`);
if (!Object.values(snapshot.sections).some((s) => s.clues.length)) {
  console.error("No playable photos: run the photo scripts and `npm run photos:check` first.");
  process.exitCode = 1;
}
