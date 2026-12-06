/*
 * Content checks for Guess photos: what is IN a photo, beside the size,
 * focus and light checks in quality.ts. Pure: the numbers come from
 * scripts/lib/content-metrics.ts, which runs a picture-and-words matcher
 * (CLIP) and a text reader (OCR) over each image.
 *
 * Four rules for every picture (cj, December 2026):
 *   1. Shows it clearly: the subject is there and big enough to see.
 *   2. Is about the answer: the photo fits its own answer better than
 *      nearly every other answer in its section.
 *   3. Doesn't give it away: the answer's name can't be read in it.
 *   4. Isn't generic: not a sunset, skyline, crowd, empty room or plain
 *      landscape that could be anywhere.
 *
 * Each section has its own limits and its own list of generic scenes. The
 * limits are set by eye on contact sheets of failures and random passes.
 */

/** What the matcher and text reader found in one photo. */
export type ContentMetrics = {
  /** Rank of the photo's own answer among every answer in its section (1 = the best fit). */
  rank: number;
  /** The matcher's similarity (cosine × 100) of the photo to its answer, to its section's kind of thing ("a photo of food") and to each generic scene. */
  sims: { answer: number; kind: number; scenes: number[] };
  /** Words the text reader found, each with its height as a share of the image height. */
  text: { text: string; height: number }[];
};

export type ContentRules = {
  /** Highest rank the own answer may have among all answers of the section. */
  maxRank: number;
  /** Lowest share for the answer (or its kind of thing, whichever fits better) against the generic scene the photo looks most like. */
  minSubject: number;
  /** Fail when the answer's name can be read in the photo. */
  noName: boolean;
};

/** A section's prompts for the matcher: how to describe an answer, and the generic scenes to rule out. */
export type ContentSection = { describe: (name: string) => string; kind: string; scenes: string[]; rules: ContentRules };

const COMMON_SCENES = ["a sunset", "a landscape", "a city street", "a crowd of people", "an empty room", "a building", "a page of text", "a map", "a drawing", "a blurry photo"];

export const CONTENT: Record<string, ContentSection> = {
  animals: {
    describe: (n) => `a photo of a ${n}, an animal`,
    kind: "a photo of an animal",
    scenes: [...COMMON_SCENES, "a river", "a bridge", "a lake", "a forest", "the sea", "a field of grass", "a zoo sign", "a museum display", "a skeleton"],
    rules: { maxRank: Infinity, minSubject: 0.3, noName: true },
  },
  foods: {
    describe: (n) => `a photo of ${n}, a food`,
    kind: "a photo of food or a drink",
    scenes: [...COMMON_SCENES, "a market stall", "a restaurant", "a kitchen", "a shop", "a menu", "a food package", "a plant in a field", "a tree"],
    // The matcher knows few dish names (good photos of kofta or idli rank in the hundreds), so food is judged on looking like food, not on its rank.
    rules: { maxRank: Infinity, minSubject: 0.3, noName: true },
  },
  objects: {
    describe: (n) => `a photo of a ${n}`,
    kind: "a photo of an object",
    scenes: [...COMMON_SCENES, "a shop shelf full of things", "a museum display case", "a room full of furniture", "a warehouse", "a person"],
    // Same for objects: the matcher can't tell a chisel from a letter opener among 1,300 things, so rank isn't used.
    rules: { maxRank: Infinity, minSubject: 0.3, noName: true },
  },
  brands: {
    describe: (n) => `a photo of a ${n} product`,
    kind: "a photo of a product",
    scenes: [...COMMON_SCENES, "a trade show booth", "a shop front", "an office building", "a store interior", "a billboard", "a factory", "a parking lot", "an airport"],
    rules: { maxRank: Infinity, minSubject: 0.8, noName: true },
  },
};

const fold = (s: string) =>
  ` ${s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/** Letters only, for matching words the reader ran together ("CocaCola"). */
const squash = (s: string) => fold(s).replace(/\s+/g, "");

/** Edit distance, for words the reader got one letter wrong ("Coca:Gola"). */
function distance(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

/**
 * Whether the answer can be read in the photo: any of its names (four or
 * more letters, brackets dropped) appears in the text found, allowing one
 * wrong letter in names of six or more letters.
 */
export function showsName(text: ContentMetrics["text"], names: string[]): boolean {
  const read = squash(text.map((t) => t.text).join(" "));
  if (!read) return false;
  return names.some((n) => {
    const name = squash(n.replace(/\s*\(.*?\)\s*/g, " "));
    if (name.length < 4) return false;
    if (read.includes(name)) return true;
    if (name.length < 6) return false;
    for (let i = 0; i + name.length <= read.length; i++) if (distance(read.slice(i, i + name.length), name) <= 1) return true;
    return false;
  });
}

/** The matcher's share for the subject against the best-fitting generic scene (softmax at CLIP's scale), and that scene's index. */
export function subjectShare(m: ContentMetrics): { share: number; scene: number } {
  const best = Math.max(m.sims.answer, m.sims.kind);
  const top = Math.max(...m.sims.scenes);
  return { share: 1 / (1 + Math.exp(top - best)), scene: m.sims.scenes.indexOf(top) };
}

/** The content check's failures for one photo (empty when it passes). `scenes`: the section's scene names, for the message. */
export function checkContent(m: ContentMetrics, names: string[], rules: ContentRules, scenes: string[] = []): string[] {
  const out: string[] = [];
  if (m.rank > rules.maxRank) out.push(`doesn't look like its answer (rank ${m.rank})`);
  const { share, scene } = subjectShare(m);
  if (share < rules.minSubject) out.push(`generic scene (${scenes[scene] ?? "scene"}, ${share.toFixed(2)})`);
  if (rules.noName && showsName(m.text, names)) out.push("shows the name");
  return out;
}
