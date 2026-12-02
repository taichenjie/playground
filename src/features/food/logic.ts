/*
 * Guess the Food's own rules: which cuisine filters a food gets from its
 * origins, and which other names are accepted as its answer. Pure; used by
 * the library import (scripts/import-foods.ts) and the tests.
 */

import { normalize } from "../../lib/guess/judge.ts";

/* ---------- Cuisine tags ---------- */

/** Origins (Wikidata items) that give a country cuisine. A dish gets one only when it has exactly one origin. */
export const COUNTRY_CUISINE: Record<string, string> = {
  Q17: "japanese",
  Q884: "korean",
  Q423: "korean",
  Q18097: "korean",
  Q148: "chinese",
  Q29520: "chinese",
  Q668: "indian",
  Q869: "thai",
  Q881: "vietnamese",
  Q38: "italian",
  Q145: "british",
  Q21: "british",
  Q22: "british",
  Q25: "british",
  Q26: "british",
  Q30: "american",
  Q96: "mexican",
};

/** Southeast Asian origins. */
export const SOUTHEAST_ASIA = new Set(["Q869", "Q881", "Q833", "Q334", "Q252", "Q928", "Q836", "Q424", "Q819", "Q921", "Q574"]);
/** Other origins counted as Asian (East, South and Central Asia; not the Middle East). */
export const OTHER_ASIA = new Set([
  "Q17", "Q884", "Q423", "Q18097", "Q148", "Q29520", "Q668", "Q843", "Q902", "Q854", "Q837", "Q917", "Q826", "Q711", "Q865", "Q8646", "Q14773",
  "Q889", "Q265", "Q874", "Q863", "Q813",
]);
/** Origins on two continents whose dishes get no region at all; Russia counts as European. */
export const NO_REGION = new Set(["Q43", "Q229", "Q230", "Q227", "Q399", "Q232"]);
export const EUROPE = "Q46";
export const RUSSIA = "Q159";

/**
 * Cuisine tags from a food's origins (Wikidata items) and their continents.
 * A country cuisine only for a single origin; a region for any number of
 * origins that all lie in it. So a dish two countries share or dispute is
 * "Asian" or "European" at most, and one claimed across regions gets none.
 */
export function cuisinesFor(origins: string[], continents: Map<string, Set<string>> = new Map()): string[] {
  if (!origins.length) return [];
  const out: string[] = [];
  if (origins.length === 1 && COUNTRY_CUISINE[origins[0]]) out.push(COUNTRY_CUISINE[origins[0]]);
  if (origins.every((o) => SOUTHEAST_ASIA.has(o))) out.push("southeast-asian", "asian");
  else if (origins.every((o) => SOUTHEAST_ASIA.has(o) || OTHER_ASIA.has(o))) out.push("asian");
  else if (origins.every((o) => o === RUSSIA || (!NO_REGION.has(o) && continents.get(o)?.has(EUROPE) && continents.get(o)!.size === 1))) out.push("european");
  return out;
}

/* ---------- Accepted names ---------- */

/** Words too general to count as naming one food: typing "noodles" isn't naming a dish. */
const GENERIC = new Set(
  [
    "food", "dish", "dishes", "meal", "snack", "dessert", "sweet", "sweets", "drink", "beverage", "noodle", "noodles", "soup", "stew", "bread",
    "cake", "cakes", "pastry", "pie", "cookie", "cookies", "biscuit", "biscuits", "candy", "fruit", "fruits", "vegetable", "vegetables", "herb",
    "spice", "sauce", "cheese", "sausage", "rice", "fish", "meat", "seafood", "salad", "curry", "dumpling", "dumplings", "tea", "coffee", "wine",
    "beer", "juice", "nut", "nuts", "berry", "berries", "pasta", "pizza", "sandwich", "pancake", "pudding", "ice cream", "chocolate", "mushroom",
  ].map(normalize),
);

/** The other number of a name's last word: "Spring roll" ↔ "Spring rolls", "Tacos" → "Taco". Latin letters only. */
export function otherNumber(name: string): string | null {
  if (!/^[\p{Script=Latin}\s'’-]+$/u.test(name)) return null;
  const m = name.match(/^(.*?)(\p{L}+)$/u);
  if (!m || m[2].length < 3) return null;
  const [, head, last] = m;
  if (/(ss|us|is)$/i.test(last)) return null;
  if (/ies$/i.test(last)) return `${head}${last.slice(0, -3)}y`;
  if (/s$/i.test(last)) return `${head}${last.slice(0, -1)}`;
  if (/[^aeiou]y$/i.test(last)) return `${head}${last.slice(0, -1)}ies`;
  if (/(ch|sh|x)$/i.test(last)) return `${head}${last}es`;
  return `${head}${last}s`;
}

/**
 * The other names a food's answer accepts: its English aliases and its names
 * in other languages (the import gives them all), plus the other number of
 * its name. Left out: names in brackets, very short or long ones, generic
 * words ("noodles") and anything that is another food's name.
 */
export function cleanAliases(name: string, names: string[], allNames: string[]): string[] {
  const own = normalize(name);
  const others = new Set(allNames.map(normalize).filter((n) => n !== own));
  const seen = new Set([own]);
  const out: string[] = [];
  const plural = otherNumber(name);
  for (const raw of [...(plural ? [plural] : []), ...names]) {
    const n = raw.replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();
    const key = normalize(n);
    if (!key || seen.has(key) || others.has(key) || GENERIC.has(key)) continue;
    if ([...n].length < 2 || n.length > 40 || /[,;:/]/.test(n)) continue;
    seen.add(key);
    out.push(n);
  }
  return out;
}
