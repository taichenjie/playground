/*
 * Measures what is in a photo for the content checks (src/lib/guess/content.ts):
 * a picture-and-words matcher (CLIP, run offline with transformers.js) and a
 * text reader (PaddleOCR models bundled in @gutenye/ocr-node, run in its own
 * process by ocr-worker.ts). The matcher's model (about 90 MB) downloads from
 * Hugging Face on first use and is cached. Used only by scripts, never by the site.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { AutoProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage } from "@huggingface/transformers";
import { CONTENT, type ContentMetrics } from "../../src/lib/guess/content.ts";

const MODEL = "Xenova/clip-vit-base-patch32";
const DIM = 512;

type Models = {
  tokenizer: Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>>;
  processor: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>;
  text: Awaited<ReturnType<typeof CLIPTextModelWithProjection.from_pretrained>>;
  vision: Awaited<ReturnType<typeof CLIPVisionModelWithProjection.from_pretrained>>;
};
let models: Models | null = null;

export async function loadContentModels() {
  models ??= {
    tokenizer: await AutoTokenizer.from_pretrained(MODEL),
    processor: await AutoProcessor.from_pretrained(MODEL),
    text: await CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: "q8" }),
    vision: await CLIPVisionModelWithProjection.from_pretrained(MODEL, { dtype: "q8" }),
  };
  return models;
}

/** Words read in a photo, with their boxes (pixels of the original image). */
export type ReadText = { text: string; height: number; box: number[][] }[];

let worker: { proc: ChildProcess; waiting: ((x: { text?: ReadText; error?: string }) => void)[] } | null = null;

/** Reads the text in a photo, through the text reader's own process. */
export function readText(path: string): Promise<ReadText> {
  if (!worker) {
    const proc = spawn(process.execPath, [fileURLToPath(new URL("./ocr-worker.ts", import.meta.url))], { stdio: ["pipe", "pipe", "inherit"] });
    const w = { proc, waiting: [] as ((x: { text?: ReadText; error?: string }) => void)[] };
    createInterface({ input: proc.stdout! }).on("line", (line) => w.waiting.shift()?.(JSON.parse(line)));
    proc.unref();
    worker = w;
  }
  const w = worker!;
  return new Promise((resolve, reject) => {
    w.waiting.push((x) => (x.error ? reject(new Error(x.error)) : resolve(x.text ?? [])));
    w.proc.stdin!.write(path + "\n");
  });
}

/** Stops the text reader's process. */
export function closeContentModels() {
  worker?.proc.stdin?.end();
  worker = null;
}
const unit = (v: Float32Array) => {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
};
const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/** Unit-length text embeddings, in batches. */
export async function embedTexts(texts: string[]): Promise<Float32Array[]> {
  const m = await loadContentModels();
  const out: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += 64) {
    const batch = texts.slice(i, i + 64);
    const { text_embeds } = await m.text(m.tokenizer(batch, { padding: true, truncation: true }));
    const data = text_embeds.data as Float32Array;
    for (let k = 0; k < batch.length; k++) out.push(unit(data.slice(k * DIM, k * DIM + DIM)));
  }
  return out;
}

/** A section's prompts, embedded once: one per answer (by answer id) and one per generic scene. */
export type SectionPrompts = { section: string; answerIds: string[]; answers: Float32Array[]; kind: Float32Array; scenes: string[]; sceneEmbeds: Float32Array[] };

export async function sectionPrompts(section: string, answers: { id: string; name: string }[]): Promise<SectionPrompts> {
  const spec = CONTENT[section];
  if (!spec) throw new Error(`No content checks for ${section}`);
  return {
    section,
    answerIds: answers.map((a) => a.id),
    answers: await embedTexts(answers.map((a) => spec.describe(a.name))),
    kind: (await embedTexts([spec.kind]))[0],
    scenes: spec.scenes,
    sceneEmbeds: await embedTexts(spec.scenes),
  };
}

/** A photo's unit-length image embedding. */
export async function embedImage(path: string): Promise<Float32Array> {
  const m = await loadContentModels();
  const png = await sharp(path).flatten({ background: "#ffffff" }).png().toBuffer();
  const image = await RawImage.fromBlob(new Blob([new Uint8Array(png)], { type: "image/png" }));
  const { image_embeds } = await m.vision(await m.processor(image));
  return unit(image_embeds.data as Float32Array);
}

/** The matcher's shares (softmax at CLIP's scale of 100) of some prompts for one image. */
export function shares(image: Float32Array, prompts: Float32Array[]): number[] {
  const sims = prompts.map((t) => 100 * dot(t, image));
  const top = Math.max(...sims);
  const ex = sims.map((x) => Math.exp(x - top));
  const sum = ex.reduce((a, b) => a + b, 0);
  return ex.map((x) => +(x / sum).toFixed(3));
}

/** Matcher and text reader results for one photo of the answer `answerId`. */
export async function measureContent(path: string, answerId: string, p: SectionPrompts): Promise<ContentMetrics> {
  await loadContentModels();
  // Both models read PNG reliably; WebP goes through sharp first.
  const e = await embedImage(path);

  const own = p.answerIds.indexOf(answerId);
  const sims = p.answers.map((a) => dot(a, e));
  const mine = own >= 0 ? sims[own] : -1;
  const rank = 1 + sims.filter((s) => s > mine).length;

  const text = (await readText(path)).map(({ text, height }) => ({ text, height }));
  const r2 = (x: number) => +(100 * x).toFixed(2);
  return { rank, sims: { answer: r2(mine), kind: r2(dot(p.kind, e)), scenes: p.sceneEmbeds.map((s) => r2(dot(s, e))) }, text };
}
