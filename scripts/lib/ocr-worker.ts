/*
 * The text reader in a process of its own: its ONNX runtime can't share a
 * process with the picture matcher's. Reads image paths from stdin, one per
 * line, and writes one JSON line per image: the words found and each one's
 * height as a share of the image height.
 */

import { createInterface } from "node:readline";
import Ocr from "@gutenye/ocr-node";
import sharp from "sharp";
import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ocr = await Ocr.create();
const dir = join(tmpdir(), "pixiq-ocr");
mkdirSync(dir, { recursive: true });
const tmp = join(dir, `${process.pid}.png`);

for await (const path of createInterface({ input: process.stdin })) {
  if (!path) continue;
  try {
    // The reader takes PNG reliably; transparent logos go on white.
    const info = await sharp(path).flatten({ background: "#ffffff" }).png().toFile(tmp);
    const found = (await ocr.detect(tmp)) as unknown as { texts: { text: string; mean: number; box: number[][] }[] };
    const text = found.texts
      .filter((t) => t.mean >= 0.6 && /[\p{L}\p{N}]/u.test(t.text))
      .map((t) => {
        const ys = t.box.map((b) => b[1]);
        return { text: t.text, height: +((Math.max(...ys) - Math.min(...ys)) / info.height).toFixed(3), box: t.box.map((b) => b.map(Math.round)) };
      });
    process.stdout.write(JSON.stringify({ path, text }) + "\n");
  } catch (e) {
    process.stdout.write(JSON.stringify({ path, error: (e as Error).message.slice(0, 120) }) + "\n");
  }
}
rmSync(tmp, { force: true });
