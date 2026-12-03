/*
 * Guess the Brand's pure rules: reading the brand list, how well known a
 * brand is, and which logo file of a team to use.
 */

/** A brand list entry, "Name|other name@Wikipedia title", read into its parts. */
export type CatalogEntry = { name: string; aliases: string[]; title: string; category: string };

export function parseCatalog(catalog: Record<string, string>): CatalogEntry[] {
  return Object.entries(catalog).flatMap(([category, text]) =>
    text
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const [names, title] = s.split("@");
        const [name, ...aliases] = names.split("|").map((n) => n.trim());
        return { name, aliases, title: (title ?? name).trim(), category };
      }),
  );
}

/** How well known a brand is, from its Wikidata sitelinks: "everyday" (Easy), "common" (Normal) or "rare" (Hard only). */
export const EVERYDAY_FAME = 50;
export const COMMON_FAME = 20;
export const tierOf = (fame: number) => (fame >= EVERYDAY_FAME ? "everyday" : fame >= COMMON_FAME ? "common" : "rare");

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Accepted names: no repeats, not the answer itself, nothing too short to mean anything. */
export function cleanAliases(name: string, aliases: string[]): string[] {
  const seen = new Set([fold(name)]);
  const out: string[] = [];
  for (const a of aliases) {
    const f = fold(a);
    if (f.length < 2 || seen.has(f)) continue;
    seen.add(f);
    out.push(a.trim());
  }
  return out;
}

/** Club words around a football club's name ("Liverpool F.C.", "FC Barcelona"). */
const CLUB_WORDS = /^(?:(?:a\.?f\.?c|f\.?c|c\.?f|s\.?c|fk|sv|ac|as|ss|ssc|us|cd|rc|ud|sd|sk|vfb|vfl|tsg|rb|ogc|rcd)\.?\s+)|(?:\s+(?:a\.?f\.?c|f\.?c|c\.?f|s\.?c|fk|sv|ac)\.?)$/gi;

/**
 * Short names a player may type for a team: "Liverpool" for "Liverpool
 * F.C."; and for American-style teams the nickname, "Lakers" for "Los
 * Angeles Lakers", "Red Sox" for "Boston Red Sox".
 */
export function teamAliases(name: string, nickname: boolean): string[] {
  const out = new Set<string>();
  const bare = name.replace(CLUB_WORDS, "").replace(CLUB_WORDS, "").trim();
  if (bare && bare !== name) out.add(bare);
  if (nickname) {
    const words = name.split(/\s+/);
    if (words.length >= 2) out.add(words.slice(-1)[0]);
    if (words.length >= 3) out.add(words.slice(-2).join(" "));
  }
  return cleanAliases(name, [...out]);
}

/** Words in a logo's file name that mean it spells the name out in full, which gives the answer away. */
const WORDMARK = /\b(wordmark|word mark|text|lettering|script)\b/i;
/** Versions to skip: for dark backgrounds, old ones, outlines. */
const POOR = /\b(white|reversed|inverted|negative|dark ?bg|dkbg|outline|old|former|historic|\d{4}[-–]\d{4})\b/i;

/**
 * Picks the logo file to show for a team or brand: a crest or emblem over a
 * wordmark, a version for light backgrounds, and otherwise the first listed
 * (Wikidata lists the current one first).
 */
export function pickLogo(files: string[]): string | null {
  if (!files.length) return null;
  const words = (f: string) => f.replace(/[_.()-]/g, " ");
  const score = (f: string) => (WORDMARK.test(words(f)) ? 2 : 0) + (POOR.test(words(f)) ? 1 : 0);
  return [...files].sort((a, b) => score(a) - score(b) || files.indexOf(a) - files.indexOf(b))[0];
}
