/*
 * The Album: every answer a player has named, per Guess section, kept in the
 * browser only. A long-term goal that compares you with nobody but yourself.
 */

import { readJSON, writeJSON } from "@/lib/storage";
import type { GuessSlug } from "./setups";

const KEY = "pixiq:album:v1";
type Album = Partial<Record<GuessSlug, string[]>>;

const load = (): Album => readJSON<Album>(KEY) ?? {};

/** How many answers in a section's Album. */
export const albumCount = (slug: GuessSlug) => load()[slug]?.length ?? 0;

/** Adds the named answers to a section's Album; returns how many were new. */
export function collect(slug: GuessSlug, names: string[]): number {
  const album = load();
  const have = new Set(album[slug] ?? []);
  const before = have.size;
  for (const n of names) if (n) have.add(n);
  if (have.size === before) return 0;
  writeJSON(KEY, { ...album, [slug]: [...have] });
  return have.size - before;
}
