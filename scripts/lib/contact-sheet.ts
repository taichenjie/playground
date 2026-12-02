/*
 * Contact sheets for checking the automatic photo checks by eye: a grid of
 * photos with their number, pass/fail and reasons, written to data/sheets/.
 *
 *   node scripts/lib/contact-sheet.ts failed          every photo that fails
 *   node scripts/lib/contact-sheet.ts passed 48 7     48 random passes (seed 7)
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import sharp from "sharp";
import { getPhoto } from "./photo-store.ts";

const [which = "failed", countArg = "48", seedArg = "1"] = process.argv.slice(2);
const db = new DatabaseSync(join("data", "guess.db"));
type Row = { id: string; media: string; name: string; quality: string };
let rows = db
  .prepare("SELECT c.id, c.media, a.name, c.quality FROM clues c JOIN answers a ON a.id = c.answer_id WHERE a.status = 'active' ORDER BY c.id")
  .all() as Row[];
rows = rows.filter((r) => {
  const q = JSON.parse(r.quality) as { passed?: boolean };
  return which === "failed" ? q.passed === false : q.passed === true;
});
if (which === "passed") {
  let s = Number(seedArg) || 1;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  rows = rows.map((r) => ({ r, k: rand() })).sort((a, b) => a.k - b.k).slice(0, Number(countArg)).map((x) => x.r);
}

const CELL = 200;
const COLS = 8;
const LABEL = 46;
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
mkdirSync(join("data", "sheets"), { recursive: true });
for (let page = 0; page * 48 < rows.length; page++) {
  const batch = rows.slice(page * 48, page * 48 + 48);
  const rowsN = Math.ceil(batch.length / COLS);
  const tiles = await Promise.all(
    batch.map(async (r, i) => {
      // Cropped the way the game shows it: a square from the top (object-cover, object-top).
      const img = await sharp(await getPhoto(r.media)).resize(CELL, CELL, { fit: "cover", position: "top" }).toBuffer();
      const q = JSON.parse(r.quality) as { failures?: string[] };
      const label = Buffer.from(
        `<svg width="${CELL}" height="${LABEL}"><rect width="100%" height="100%" fill="#111"/>` +
          `<text x="4" y="15" font-size="13" font-family="Arial" fill="#ffd34d">${page * 48 + i + 1}. ${esc(r.name.slice(0, 22))}</text>` +
          `<text x="4" y="32" font-size="10" font-family="Arial" fill="#ff8a80">${esc((q.failures ?? []).join("; ").slice(0, 40))}</text>` +
          `<text x="4" y="43" font-size="10" font-family="Arial" fill="#ff8a80">${esc((q.failures ?? []).join("; ").slice(40, 80))}</text></svg>`,
      );
      const x = (i % COLS) * CELL;
      const y = Math.floor(i / COLS) * (CELL + LABEL);
      return [
        { input: img, left: x, top: y },
        { input: label, left: x, top: y + CELL },
      ];
    }),
  );
  const out = join("data", "sheets", `${which}-${page + 1}.jpg`);
  await sharp({ create: { width: COLS * CELL, height: rowsN * (CELL + LABEL), channels: 3, background: "#000" } })
    .composite(tiles.flat())
    .jpeg({ quality: 80 })
    .toFile(out);
  console.log(out, batch.length);
}
