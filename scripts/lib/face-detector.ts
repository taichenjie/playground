/*
 * Face measurements for the automatic photo checks, using the Human library
 * (MIT, https://github.com/vladmandic/human) on TensorFlow's WebAssembly
 * backend. Its models ship inside the npm package, so nothing is fetched
 * from the internet. Used only by scripts/check-photos.ts, never by the site.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import type { FaceMetrics } from "../../src/lib/guess/quality.ts";

const require = createRequire(import.meta.url);
// The package's "exports" map is malformed for current Node, so its files are loaded by path.
const HUMAN = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "node_modules", "@vladmandic", "human");

/** Faces below this detection confidence are ignored entirely (background blur, posters). */
const MIN_FACE = 0.5;
/** A face at least this large relative to the main face counts as a second person; blurred bystanders don't. */
const SECOND_FACE_SIZE = 0.5;
/** Share of the face box that must be inside the visible square. */
const IN_VIEW = 0.5;

type Box = [number, number, number, number];
type HumanFace = { score: number; boxScore: number; faceScore: number; box: Box; mesh: number[][]; annotations: Record<string, number[][]> };
type HumanInstance = {
  load(): Promise<void>;
  warmup(): Promise<unknown>;
  detect(input: unknown): Promise<{ face: HumanFace[] }>;
  tf: {
    tensor(data: Uint8Array | Float32Array, shape: number[], dtype?: string): { dispose(): void };
    io: { registerLoadRouter(router: (url: string | string[]) => { load(): Promise<unknown> } | null): void };
  };
};

/**
 * TensorFlow can only read file:// models through its native Node build;
 * on the WebAssembly backend this loader reads the model files from disk.
 */
function fileLoader(url: string | string[]) {
  const href = Array.isArray(url) ? url[0] : url;
  if (typeof href !== "string" || !href.startsWith("file://")) return null;
  return {
    async load() {
      const path = fileURLToPath(href);
      const model = JSON.parse(readFileSync(path, "utf8"));
      const specs = model.weightsManifest.flatMap((g: { weights: unknown[] }) => g.weights);
      const buffers = model.weightsManifest.flatMap((g: { paths: string[] }) => g.paths.map((p) => readFileSync(join(dirname(path), p))));
      const all = Buffer.concat(buffers);
      return {
        modelTopology: model.modelTopology,
        format: model.format,
        generatedBy: model.generatedBy,
        convertedBy: model.convertedBy,
        signature: model.signature,
        userDefinedMetadata: model.userDefinedMetadata,
        weightSpecs: specs,
        weightData: all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength),
      };
    },
  };
}

let human: HumanInstance | null = null;

export async function loadFaceDetector() {
  if (human) return;
  require("@tensorflow/tfjs-backend-wasm");
  const { Human } = require(join(HUMAN, "dist", "human.node-wasm.js"));
  human = new Human({
    backend: "wasm",
    wasmPath: `${pathToFileURL(join(require.resolve("@tensorflow/tfjs-backend-wasm/package.json"), "..", "dist")).href}/`,
    wasmPlatformFetch: false,
    modelBasePath: `${pathToFileURL(join(HUMAN, "models")).href}/`,
    debug: false,
    cacheSensitivity: 0,
    filter: { enabled: false },
    face: {
      enabled: true,
      detector: { enabled: true, rotation: true, maxDetected: 6, minConfidence: 0.3, return: false },
      mesh: { enabled: true },
      iris: { enabled: false },
      attention: { enabled: false },
      description: { enabled: false },
      emotion: { enabled: false },
      antispoof: { enabled: false },
      liveness: { enabled: false },
    },
    body: { enabled: false },
    hand: { enabled: false },
    object: { enabled: false },
    gesture: { enabled: false },
    segmentation: { enabled: false },
  }) as HumanInstance;
  human.tf.io.registerLoadRouter(fileLoader);
  await human.load();
}

type Pixels = { data: Buffer; width: number; height: number };

async function detect(img: Pixels, offset = { x: 0, y: 0, scale: 1 }): Promise<HumanFace[]> {
  const tensor = human!.tf.tensor(new Uint8Array(img.data), [1, img.height, img.width, 3], "int32");
  try {
    const { face } = await human!.detect(tensor);
    // Map boxes and landmarks back onto the original photo.
    const map = (x: number, y: number): [number, number] => [x / offset.scale + offset.x, y / offset.scale + offset.y];
    return face.map((f) => {
      const [x, y] = map(f.box[0], f.box[1]);
      const box: Box = [x, y, f.box[2] / offset.scale, f.box[3] / offset.scale];
      const annotations = Object.fromEntries(
        Object.entries(f.annotations ?? {})
          .filter(([, pts]) => Array.isArray(pts) && pts.every((p) => Array.isArray(p)))
          .map(([k, pts]) => [k, pts.map((p) => [...map(p[0], p[1]), p[2] ?? 0])]),
      );
      return { ...f, box, annotations };
    });
  } finally {
    tensor.dispose();
  }
}

/** Mean brightness, texture and colour (red and green share) of the area around some landmarks. */
function patch(img: Pixels, pts: number[][], pad: number) {
  if (!pts?.length) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs) - pad));
  const x1 = Math.min(img.width - 1, Math.ceil(Math.max(...xs) + pad));
  const y0 = Math.max(0, Math.floor(Math.min(...ys) - pad));
  const y1 = Math.min(img.height - 1, Math.ceil(Math.max(...ys) + pad));
  let n = 0, sum = 0, sq = 0, rs = 0, gs = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * img.width + x) * 3;
      const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      sum += l; sq += l * l; n++;
      const t = r + g + b + 1;
      rs += r / t; gs += g / t;
    }
  }
  if (!n) return null;
  const mean = sum / n;
  return { mean, sd: Math.sqrt(Math.max(0, sq / n - mean * mean)), r: rs / n, g: gs / n };
}

/**
 * Whether the eyes and mouth look like skin-framed features rather than
 * something covering them. Sunglasses make the eye area far darker and
 * flatter than the cheeks; a mask makes the mouth area a different colour
 * from the cheeks with little texture.
 */
export function features(img: Pixels, f: HumanFace) {
  const a = f.annotations;
  const size = Math.max(f.box[2], f.box[3]);
  const cheeks = [patch(img, a.leftCheek, size * 0.05), patch(img, a.rightCheek, size * 0.05)].filter(Boolean) as NonNullable<ReturnType<typeof patch>>[];
  const cheek = cheeks.length ? { mean: cheeks.reduce((s, c) => s + c.mean, 0) / cheeks.length, r: cheeks.reduce((s, c) => s + c.r, 0) / cheeks.length, g: cheeks.reduce((s, c) => s + c.g, 0) / cheeks.length } : null;
  const eyes = [
    patch(img, [...(a.leftEyeUpper0 ?? []), ...(a.leftEyeLower0 ?? [])], size * 0.02),
    patch(img, [...(a.rightEyeUpper0 ?? []), ...(a.rightEyeLower0 ?? [])], size * 0.02),
  ];
  const mouth = patch(img, [...(a.lipsUpperOuter ?? []), ...(a.lipsLowerOuter ?? [])], size * 0.03);
  return { cheek, eyes, mouth };
}

/** Detects faces in an image (file path or bytes) and summarises the main one for checkPhoto. */
export async function measureFace(file: string | Buffer): Promise<FaceMetrics & { detail?: unknown; box?: Box }> {
  if (!human) await loadFaceDetector();
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const img: Pixels = { data, width: info.width, height: info.height };
  let found = (await detect(img)).filter((f) => f.boxScore >= MIN_FACE);
  if (!found.length) {
    // Full-length shots: the face is too small for the detector, so look again in a zoomed square from the top.
    const side = Math.min(info.width, Math.round(info.height * 0.6));
    const left = Math.round((info.width - side) / 2);
    const crop = await sharp(file).removeAlpha().extract({ left, top: 0, width: side, height: side }).resize(512, 512).raw().toBuffer();
    found = (await detect({ data: crop, width: 512, height: 512 }, { x: left, y: 0, scale: 512 / side })).filter((f) => f.boxScore >= MIN_FACE);
  }
  const faces = found.sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3]);
  if (!faces.length) return { count: 0, score: 0, area: 0, inFrame: false, landmarks: 0 };
  const main = faces[0];
  const mainArea = main.box[2] * main.box[3];
  const count = faces.filter((f) => f.box[2] * f.box[3] >= mainArea * SECOND_FACE_SIZE).length;
  const [x, y, w, h] = main.box;
  // The game shows a square: tall photos cropped from the top, wide ones from the middle.
  const side = Math.min(info.width, info.height);
  const sq = info.height > info.width ? { x: 0, y: 0 } : { x: (info.width - side) / 2, y: 0 };
  // Tight close-ups are fine; what matters is that the face itself is in view.
  const overlapW = Math.max(0, Math.min(x + w, sq.x + side) - Math.max(x, sq.x));
  const overlapH = Math.max(0, Math.min(y + h, sq.y + side) - Math.max(y, sq.y));
  const cx = x + w / 2;
  const cy = y + h / 2;
  const centred = cx >= sq.x && cx <= sq.x + side && cy >= sq.y && cy <= sq.y + side;
  const inFrame = centred && (overlapW * overlapH) / Math.max(1, w * h) >= IN_VIEW;
  const detail = features(img, main);
  return {
    count,
    score: main.boxScore,
    area: mainArea / (info.width * info.height),
    size: h / side,
    inFrame,
    landmarks: visibleShare(detail),
    detail,
    box: main.box,
  };
}

/**
 * Limits for treating an eye or the mouth as covered. Calibrated (Dec 2026,
 * scripts/lib/calibrate-cover.ts) on 63 approved photos and the same photos
 * with dark glasses or a mask painted on:
 *   texture (spread) uncovered eyes ≥ 17, mouths ≥ 20; painted-on covers ≈ 0
 *   eye brightness vs cheeks: uncovered ≥ 0.28; dark glasses ≤ 0.15
 * then checked by eye against real photos: opaque dark glasses put both
 * eyes under about 0.32 of the cheeks. Mirrored and lightly tinted lenses
 * measure like bare eyes and are NOT caught by these rules.
 */
export const COVER = { flatEye: 10, darkEye: 0.32, flatMouth: 12, maskColour: 0.08, maskTexture: 22 };

/** Share of the eyes and mouth that look uncovered, 0–1. */
export function visibleShare(d: ReturnType<typeof features>): number {
  if (!d.cheek) return 1;
  const parts: boolean[] = [];
  const eyes = d.eyes.filter(Boolean) as NonNullable<(typeof d.eyes)[number]>[];
  // Dark glasses cover both eyes; one eye in shadow is just lighting.
  // Reflections give dark lenses texture, so only brightness counts here.
  const dark = (e: (typeof eyes)[number]) => e.mean / Math.max(1, d.cheek!.mean) < COVER.darkEye;
  const glasses = eyes.length === 2 && eyes.every(dark);
  for (const e of eyes) parts.push(!(glasses || e.sd < COVER.flatEye));
  if (d.mouth) {
    const colour = Math.hypot(d.mouth.r - d.cheek.r, d.mouth.g - d.cheek.g);
    const covered = d.mouth.sd < COVER.flatMouth || (colour > COVER.maskColour && d.mouth.sd < COVER.maskTexture);
    parts.push(!covered);
  }
  return parts.length ? parts.filter(Boolean).length / parts.length : 1;
}
