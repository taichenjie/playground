/*
 * Guess the Animal's own rules: an animal's filter tags, its photos'
 * starting difficulty, and where the zoom-out starts on a photo. Pure, no
 * browser or server APIs.
 */

import type { Facets } from "../../lib/guess/filters.ts";
import { BREED_CATEGORIES, CATEGORIES, type RegionId } from "./roster.ts";

/** An animal as stored in animals.json (the importer's output from the roster and Wikidata). */
export type Animal = {
  /** "animal-" and the Wikidata id: stable when a name changes. */
  id: string;
  qid: string;
  /** English Wikipedia title it was found by. */
  title: string;
  name: string;
  /** Other accepted answers: the roster's, plus Wikidata's English names and the scientific name. */
  aliases: string[];
  category: string;
  regions: RegionId[];
  /** Number of language Wikipedias with an article: how well known it is. */
  fame: number;
};

/** What a photo shows: a grown animal, or a young one (cub, chick, calf…) for "Baby animals". */
export const PHOTO_KINDS = ["adult", "baby"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

/** A photo as stored in photos.json. */
export type AnimalPhoto = {
  /** The first 10 hex characters of the stored image's SHA-256. */
  id: string;
  /** The animal's id in animals.json. */
  animal: string;
  kind: PhotoKind;
  /** Storage key, e.g. "animals/3f9a0c1b2d.webp": served from public/ locally or from R2. */
  image: string;
  /** The Commons file it was made from. */
  file: string;
  credit: { artist: string; license: string; licenseUrl: string; source: string };
  width: number;
  height: number;
  /** Where the zoom starts, as fractions of the square the game shows (see bestFocus). */
  focus: [number, number];
  checks: { passed: boolean; failures: string[] };
  /** A person's decision. "unreviewed": the checks decide. */
  status: "unreviewed" | "allowed" | "rejected";
};

/** "pool": breeds only play when their category is picked (see the Animal setup). */
export function facetsOf(a: Pick<Animal, "category" | "regions">): Facets {
  const theme = CATEGORIES.find((c) => c.id === a.category)?.theme;
  return {
    category: [a.category],
    ...(theme ? { theme: [theme] } : {}),
    ...(a.regions.length ? { region: [...a.regions] } : {}),
    pool: [BREED_CATEGORIES.includes(a.category) ? "breeds" : "main"],
  };
}

/** A photo's starting difficulty: how well known the animal is (its fame percentile), a young one a little harder. */
export const easinessFor = (famePercentile: number, kind: PhotoKind) => Math.min(1, Math.max(0, famePercentile - (kind === "baby" ? 0.1 : 0)));

/* ---------- Where the zoom starts ---------- */

/**
 * Picks where a zoom-out should start on a photo: the most detailed patch
 * (fur, feathers, an eye or scales are sharp; wildlife backgrounds are
 * usually soft), with a pull towards the middle so it lands on the animal
 * rather than a sharp twig at the edge.
 *
 * `edges`: edge strength per pixel of the square the game shows, row by row,
 * `size` × `size`. `window`: the patch's side in pixels, about size / zoom.
 * Returns the patch's centre as fractions of the side, [x, y].
 */
export function bestFocus(edges: ArrayLike<number>, size: number, window: number): [number, number] {
  const w = Math.max(1, Math.min(size, Math.round(window)));
  // Summed-area table, so each window's total is four lookups.
  const sat = new Float64Array((size + 1) * (size + 1));
  for (let y = 0; y < size; y++) {
    let row = 0;
    for (let x = 0; x < size; x++) {
      row += edges[y * size + x];
      sat[(y + 1) * (size + 1) + x + 1] = sat[y * (size + 1) + x + 1] + row;
    }
  }
  const sum = (x: number, y: number) => sat[(y + w) * (size + 1) + x + w] - sat[y * (size + 1) + x + w] - sat[(y + w) * (size + 1) + x] + sat[y * (size + 1) + x];
  let best = { score: -Infinity, x: (size - w) / 2, y: (size - w) / 2 };
  const half = size / 2;
  for (let y = 0; y + w <= size; y++) {
    for (let x = 0; x + w <= size; x++) {
      const cx = x + w / 2;
      const cy = y + w / 2;
      // 1 in the middle, 0.45 in a corner.
      const off = Math.hypot(cx - half, cy - half) / Math.hypot(half, half);
      const score = sum(x, y) * (1 - 0.55 * off);
      if (score > best.score) best = { score, x, y };
    }
  }
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return [round((best.x + w / 2) / size), round((best.y + w / 2) / size)];
}
