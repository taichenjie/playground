/*
 * The Guess library as the game reads it: every section's active answers and
 * playable photos, held in memory.
 *
 * The library only changes when the photo lists change, so it doesn't need
 * a live database. On the laptop it comes straight from data/guess.db (kept
 * in step with the JSON lists). For Cloudflare, `npm run library` exports the
 * same thing to a file that ships inside the Worker, so picking a round
 * costs no database reads at all. Ratings learned from play are laid over it
 * from the store (store.ts).
 */

import type { ClueRow } from "./db.ts";
import { matchesFilter, type FacetFilter, type Facets } from "./filters.ts";
import type { PictureLevel, Reach } from "./levels.ts";
import type { Named } from "./judge.ts";

/** An answer: what players type, its filter tags, and (for people) the gender pick-from-four decoys must match. */
export type LibraryAnswer = { id: string; name: string; aliases: string[]; fame: number; facets: Facets; gender?: string };
/** A playable photo. `rating` is its starting rating; `level` and `reach` include any hand check. */
export type LibraryClue = {
  id: string;
  answerId: string;
  kind: string;
  level: PictureLevel;
  reach: Reach;
  rating: number;
  media: string;
  credit: unknown;
  focus?: [number, number];
};
export type LibrarySection = { answers: LibraryAnswer[]; clues: LibraryClue[] };
export type LibrarySnapshot = { version: string; sections: Record<string, LibrarySection> };

/** One section, indexed for the game. */
export class SectionIndex {
  readonly clues: ClueRow[];
  readonly names: Named[];
  /** Each answer's name, by answer id. */
  readonly nameOf: Map<string, string>;
  private readonly byClue: Map<string, ClueRow>;
  readonly genders: Map<string, string>;

  constructor(section: LibrarySection) {
    const answers = new Map(section.answers.map((a) => [a.id, a]));
    this.names = section.answers.map((a) => ({ id: a.id, name: a.name, aliases: a.aliases }));
    this.nameOf = new Map(section.answers.map((a) => [a.id, a.name]));
    this.genders = new Map(section.answers.flatMap((a) => (a.gender ? [[a.id, a.gender] as const] : [])));
    this.clues = section.clues.flatMap((c) => {
      const a = answers.get(c.answerId);
      if (!a) return [];
      const row: ClueRow = {
        clueId: c.id,
        answerId: c.answerId,
        name: a.name,
        aliases: a.aliases,
        fame: a.fame,
        rating: c.rating,
        plays: 0,
        kind: c.kind,
        level: c.level,
        reach: c.reach,
        media: c.media,
        credit: c.credit,
        facets: a.facets,
        ...(c.focus ? { focus: c.focus } : {}),
      };
      return [row];
    });
    this.byClue = new Map(this.clues.map((c) => [c.clueId, c]));
  }

  /** Playable clues that match a filter. */
  query(filter: FacetFilter = {}): ClueRow[] {
    return Object.values(filter).some((v) => v.length) ? this.clues.filter((c) => matchesFilter(c.facets, filter)) : this.clues;
  }

  /** A playable clue by id. */
  clue(id: string): ClueRow | null {
    return this.byClue.get(id) ?? null;
  }
}

/** The whole library, each section indexed the first time it's asked for. */
export class Library {
  private readonly indexed = new Map<string, SectionIndex>();
  readonly snapshot: LibrarySnapshot;
  constructor(snapshot: LibrarySnapshot) {
    this.snapshot = snapshot;
  }
  get version() {
    return this.snapshot.version;
  }
  section(name: string): SectionIndex {
    let s = this.indexed.get(name);
    if (!s) {
      s = new SectionIndex(this.snapshot.sections[name] ?? { answers: [], clues: [] });
      this.indexed.set(name, s);
    }
    return s;
  }
}
