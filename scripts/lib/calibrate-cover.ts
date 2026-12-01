/*
 * One-off calibration for the "face covered" check: measures eye and mouth
 * areas on approved photos, then on the same photos with dark glasses or a
 * mask painted on, so the limits in face-detector.ts (COVER) can be set
 * where they separate the two. Run: node scripts/lib/calibrate-cover.ts
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { measureFace } from "./face-detector.ts";

type Face = { image: string; status: string; name: string };
const faces = (JSON.parse(readFileSync("src/features/whos-that/faces.json", "utf8")) as Face[]).filter((f) => f.status === "approved");
const sample = faces.filter((_, i) => i % 12 === 0);

type Detail = { cheek: { mean: number; r: number; g: number } | null; eyes: ({ mean: number; sd: number } | null)[]; mouth: { mean: number; sd: number; r: number; g: number } | null };
const feats = (d: Detail) => {
  if (!d?.cheek) return null;
  const eyes = d.eyes.filter(Boolean) as { mean: number; sd: number }[];
  return {
    eyeRatio: Math.min(...eyes.map((e) => e.mean / Math.max(1, d.cheek!.mean))),
    eyeSd: Math.min(...eyes.map((e) => e.sd)),
    mouthColour: d.mouth ? Math.hypot(d.mouth.r - d.cheek.r, d.mouth.g - d.cheek.g) : 0,
    mouthSd: d.mouth?.sd ?? 99,
  };
};

const rows: { kind: string; name: string; f: ReturnType<typeof feats>; landmarks: number; found: boolean }[] = [];
for (const f of sample) {
  const file = join("public", f.image);
  const clean = (await measureFace(file)) as { landmarks: number; count: number; detail?: Detail; box?: number[] };
  if (!clean.count || !clean.detail) continue;
  rows.push({ kind: "clean", name: f.name, f: feats(clean.detail), landmarks: clean.landmarks, found: true });
  const d = clean.detail as Detail & { eyesBox?: number[] };
  const meta = await sharp(file).metadata();
  // Rebuild rough boxes for the eyes and mouth from the measured patches' landmarks is not stored; use face proportions instead.
  const det = (await measureFaceBoxes(file)) ?? null;
  if (!det) continue;
  const [x, y, w, h] = det;
  const glasses = Buffer.from(
    `<svg width="${meta.width}" height="${meta.height}"><rect x="${x + w * 0.12}" y="${y + h * 0.3}" width="${w * 0.76}" height="${h * 0.2}" rx="${h * 0.06}" fill="#0b0b0b"/></svg>`,
  );
  const mask = Buffer.from(
    `<svg width="${meta.width}" height="${meta.height}"><rect x="${x + w * 0.1}" y="${y + h * 0.55}" width="${w * 0.8}" height="${h * 0.45}" rx="${h * 0.08}" fill="#a9c8e8"/></svg>`,
  );
  for (const [kind, overlay] of [["glasses", glasses], ["mask", mask]] as const) {
    const tmp = join("data", `calib-${kind}.png`);
    await sharp(file).composite([{ input: overlay }]).png().toFile(tmp);
    const m = (await measureFace(tmp)) as { landmarks: number; count: number; detail?: Detail };
    rows.push({ kind, name: f.name, f: m.detail ? feats(m.detail) : null, landmarks: m.landmarks, found: m.count > 0 });
  }
  void d;
}

async function measureFaceBoxes(file: string) {
  const m = (await measureFace(file)) as { detail?: Detail } & { box?: number[] };
  return m.box ?? null;
}

const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor(p * (xs.length - 1))];
for (const kind of ["clean", "glasses", "mask"]) {
  const rs = rows.filter((r) => r.kind === kind);
  const ok = rs.filter((r) => r.f);
  console.log(`\n${kind}: ${rs.length} photos, face still found in ${rs.filter((r) => r.found).length}`);
  for (const k of ["eyeRatio", "eyeSd", "mouthColour", "mouthSd"] as const) {
    console.log(`  ${k}: ${[0.02, 0.1, 0.5, 0.9, 0.98].map((p) => q(ok.map((r) => r.f![k]), p)?.toFixed(3)).join("  ")}`);
  }
  console.log(`  landmarks (current limits): ${[0, 0.1, 0.5].map((p) => q(rs.map((r) => r.landmarks), p)?.toFixed(2)).join("  ")}; below 0.9: ${rs.filter((r) => r.landmarks < 0.9).length}`);
}
