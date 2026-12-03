/*
 * Facet filters and relative difficulty, shared by every Guess section. Pure.
 *
 * Every answer carries facets: named lists of values, e.g.
 *   { category: ["athletes"], sport: ["Football"], team: ["Liverpool", "Egypt"], era: ["now"] }
 * A filter picks values per facet. Values within one facet are alternatives
 * (Football OR Basketball); different facets must all match (Football AND
 * Korea). So any combination is just a filter, and nothing per combination
 * has to be stored.
 */

export type Facets = Record<string, string[]>;
/** Facet name → accepted values. A facet left out (or empty) doesn't filter. */
export type FacetFilter = Record<string, string[]>;

/**
 * The difficulty a player picks: one level of pictures (see levels.ts), or
 * "mix", the default: Easy and Medium pictures, and every level once a
 * filter is picked.
 */
export type Level = "mix" | "easy" | "medium" | "hard";

export function matchesFilter(facets: Facets, filter: FacetFilter): boolean {
  for (const [facet, wanted] of Object.entries(filter)) {
    if (!wanted.length) continue;
    const have = facets[facet] ?? [];
    if (!wanted.some((v) => have.includes(v))) return false;
  }
  return true;
}

/** The filter without one facet, for counting what each of that facet's choices would give. */
export const without = (filter: FacetFilter, facet: string): FacetFilter =>
  Object.fromEntries(Object.entries(filter).filter(([k]) => k !== facet));

/** Counts of answers per value of one facet, among those matching the other filters. */
export function facetCounts<T extends { facets: Facets; answerId: string }>(items: T[], filter: FacetFilter, facet: string): Record<string, number> {
  const others = without(filter, facet);
  const seen = new Map<string, Set<string>>();
  for (const item of items) {
    if (!matchesFilter(item.facets, others)) continue;
    for (const v of item.facets[facet] ?? []) {
      if (!seen.has(v)) seen.set(v, new Set());
      seen.get(v)!.add(item.answerId);
    }
  }
  return Object.fromEntries([...seen].map(([v, ids]) => [v, ids.size]));
}
