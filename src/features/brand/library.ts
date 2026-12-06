/*
 * Guess the Brand on the shared Guess engine: loads the imported brands and
 * teams (src/features/brand/brands.json) and their photos and logos
 * (photos.json, the photo builder's output plus any review decisions) into
 * the "brands" section of the Guess database.
 *
 * No "server-only" here so the command-line scripts can use it too; only
 * server.ts and the scripts import it.
 */

import { getMeta, retireMissing, setMeta, setQuality, upsertAnswer, upsertClue, type Db } from "../../lib/guess/db.ts";
import type { Facets } from "../../lib/guess/filters.ts";
import { priorRating } from "../../lib/guess/rating.ts";
import { hash, type Credit, type Focus } from "../guess/logic.ts";
import { BLANK_REJECTED, type BlankDesign } from "./blank.ts";
import { categoryOf } from "./categories.ts";
import { brandTags } from "../guess/levels.ts";

export const SECTION = "brands";
/** Bump when the way the import or photos.json maps into the database changes, to force a re-sync. */
const SYNC_RULES = "4: only blank logos play";

/** A brand or team as scripts/import-brands.ts writes it. */
export type ImportedBrand = {
  /** Wikidata item. */
  qid: string;
  /** The answer, as on the pack or crest. */
  name: string;
  /** Other accepted answers: nicknames and short forms. */
  aliases: string[];
  /** Every category it's listed in, the first being its own. */
  categories: string[];
  /** For a team, its league id (categories.ts LEAGUE_OPTIONS). */
  league?: string;
  /** Region filter tags (categories.ts BRAND_REGIONS). */
  regions: string[];
  /** Wikidata sitelinks: roughly how many language Wikipedias write about it. */
  fame: number;
  /** Its logo files on Commons (Wikidata P154); none means it plays with product photos only. */
  logos: string[];
  /** Its pictures on Wikidata (P18). */
  images: string[];
  /** Its Commons category, where the photo builder looks for product photos. */
  commons?: string;
};

/** A product photo or logo as stored in photos.json. */
export type BrandPhoto = {
  /** The first 10 hex characters of the stored image's SHA-256. */
  id: string;
  /** The brand's Wikidata id. */
  brand: string;
  /** A product photo (zooms out) or a logo (uncovered tile by tile). */
  kind: "product" | "logo";
  /** Storage key, e.g. "brands/3f9a0c1b2d.webp": served from public/ locally or from R2. */
  image: string;
  /** The Commons file it was made from. */
  file: string;
  credit: Credit;
  width: number;
  height: number;
  /** For a product photo: where the zoom starts. */
  focus?: Focus;
  checks: { passed: boolean; failures: string[] };
  /** For a logo: the copy with its lettering erased (scripts/blank-logos.ts), set only when enough design is left. Only blank logos play. */
  blank?: string;
  /** For a logo: what blanking measured (see blank.ts). */
  design?: BlankDesign;
  status: "unreviewed" | "allowed" | "rejected";
};

export const answerIdFor = (qid: string) => `brand-${qid}`;

export const facetsOf = (b: ImportedBrand): Facets => ({
  category: b.categories,
  theme: [...new Set(b.categories.map((c) => categoryOf(c)?.theme ?? "shops"))],
  region: b.regions,
  ...(b.league ? { league: [b.league] } : {}),
});

/** Starting difficulty from the brand's fame rank; a logo starts a little easier than a product close-up. */
export function priors(brands: ImportedBrand[]): Map<string, number> {
  const sorted = [...brands].sort((a, b) => a.fame - b.fame || a.qid.localeCompare(b.qid));
  return new Map(sorted.map((b, i) => [b.qid, sorted.length > 1 ? i / (sorted.length - 1) : 0.5]));
}

export function syncBrands(db: Db, brands: ImportedBrand[], photos: BrandPhoto[], force = false): boolean {
  const version = String(hash(SYNC_RULES + JSON.stringify(brands) + JSON.stringify(photos)));
  if (!force && getMeta(db, "brands:source") === version) return false;
  const byQid = new Map(brands.map((b) => [b.qid, b]));
  const rank = priors(brands);
  db.exec("BEGIN");
  try {
    for (const b of brands) upsertAnswer(db, { id: answerIdFor(b.qid), section: SECTION, name: b.name, aliases: b.aliases, fame: b.fame, facets: facetsOf(b) });
    for (const p of photos) {
      const b = byQid.get(p.brand);
      if (!b) continue;
      const easiness = Math.min(1, rank.get(b.qid)! + (p.kind === "logo" ? 0.1 : 0));
      // Logos play only blank, with the name erased and a design left (cj, December 2026); wordmarks stay out.
      // Product photos don't play: they either show the name or are too generic to guess (cj, December 2026).
      const logoOk = p.kind === "logo" && !!p.blank && !BLANK_REJECTED[p.brand];
      upsertClue(db, {
        id: p.id,
        answerId: answerIdFor(b.qid),
        kind: p.kind,
        media: p.kind === "logo" && p.blank ? p.blank : p.image,
        credit: p.credit,
        width: p.width,
        height: p.height,
        ...(p.focus ? { focus: p.focus } : {}),
        ...brandTags(b),
        prior: priorRating(easiness),
        reviewed: p.status === "allowed" ? "approved" : p.status === "rejected" ? "rejected" : null,
      });
      const checks = logoOk ? p.checks : { passed: false, failures: [...p.checks.failures, p.kind === "logo" ? "logo: no blank version with a design left" : "product photos don't play"] };
      setQuality(db, p.id, checks, checks.passed);
    }
    const keep = new Set(photos.map((p) => p.id));
    const stale = db.prepare("SELECT c.id FROM clues c JOIN answers a ON a.id = c.answer_id WHERE a.section = ? AND c.status != 'rejected'").all(SECTION) as { id: string }[];
    const drop = db.prepare("UPDATE clues SET status = 'rejected' WHERE id = ?");
    for (const r of stale) if (!keep.has(r.id)) drop.run(r.id);
    retireMissing(db, SECTION, brands.map((b) => answerIdFor(b.qid)));
    setMeta(db, "brands:source", version);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return true;
}
