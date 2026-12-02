/*
 * Filter tags for people, worked out from Wikidata by scripts/build-faces.ts
 * and stored in faces.json: teams, leagues, positions and decades for
 * athletes; groups and genres for musicians; gender for everyone. Pure, so
 * the rules can be tested without the network.
 */

export type Tags = Record<string, string[]>;

/* ---------- Teams ---------- */

/** Youth, reserve and age-group sides: not what anyone means by "played for Barcelona". */
const NOT_SENIOR =
  /\b(u-?\s?\d{2}|under[- ]\d{2}|youth|reserves?|academy|juniors?|amateurs?|olympic|primavera|castilla|b team|b-team|ii|iii)\b|\sb$|\sc$|(^|\s)(jong)\s/i;

export const isSeniorTeam = (label: string) => !NOT_SENIOR.test(label);

/* ---------- Positions ---------- */

/** Football positions come in dozens of shades on Wikidata; the filter uses the four everyone knows. */
const FOOTBALL_POSITION: [RegExp, string][] = [
  [/goalkeeper|goalie/i, "Goalkeeper"],
  [/back\b|defender|sweeper|libero|stopper/i, "Defender"],
  [/midfield|playmaker|regista|mezzala|trequartista/i, "Midfielder"],
  [/forward|striker|winger|centre-forward|center forward|attacker/i, "Forward"],
];

const capital = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** A position's filter label: football's four groups, other sports' own names. */
export function positionLabel(label: string, sport: string | null): string | null {
  if (!label || /^Q\d+$/.test(label)) return null;
  if (sport === "Football") return FOOTBALL_POSITION.find(([re]) => re.test(label))?.[1] ?? null;
  return capital(label.trim());
}

/* ---------- Decades ---------- */

export type Spell = { from: number | null; to: number | null };

/**
 * Decades someone played in ("2000s", "2010s"), from their team spells.
 * Without dates on any spell, a typical career is assumed: age 20 to 34.
 */
export function decadesPlayed(spells: Spell[], born: number | null, now: number): string[] {
  const out = new Set<number>();
  for (const s of spells) {
    if (!s.from && !s.to) continue;
    const from = s.from ?? s.to!;
    const to = Math.min(now, s.to ?? (s.from && now - s.from <= 25 ? now : from));
    for (let y = Math.floor(from / 10) * 10; y <= to; y += 10) out.add(y);
  }
  if (!out.size && born) for (let y = born + 20; y <= Math.min(now, born + 34); y++) out.add(Math.floor(y / 10) * 10);
  return [...out]
    .filter((d) => d >= 1950)
    .sort((a, b) => a - b)
    .map((d) => `${d}s`);
}

/* ---------- Music ---------- */

/** What a group's type must look like to count as a band, so "member of UNICEF" isn't a group tag. */
export const MUSICAL_GROUP = /\b(musical|music|vocal|idol|pop|rock|hip hop|girl|boy)\s+(group|band|ensemble|unit)\b|\bband\b|\bduo\b|\btrio\b|\bquartet\b|\bgirl group\b|\bboy band\b/i;

/** Genre buckets for the filter, checked in order; a singer gets up to three. */
const GENRES: [RegExp, string][] = [
  [/k-pop|korean|k-r&b|k-hip/i, "K-pop"],
  [/j-pop|japanese|anison|enka|city pop|j-rock/i, "J-pop"],
  [/c-pop|mandopop|cantopop|chinese/i, "C-pop"],
  [/latin|reggaeton|salsa|bachata|regional mexican|cumbia|bossa|samba|sertanejo|tango|urbano|ranchera|mariachi|merengue|forró|corrido|funk carioca|banda/i, "Latin"],
  [/hip[ -]?hop|\brap\b|rapping|trap|drill|grime|gangsta/i, "Hip hop"],
  [/r&b|rhythm and blues|soul|funk|neo soul|gospel|motown/i, "R&B & soul"],
  [/rock|metal|punk|grunge|indie|alternative|emo|shoegaze/i, "Rock"],
  [/country|bluegrass|americana|folk/i, "Country & folk"],
  [/electronic|house|techno|edm|dance|trance|dubstep|disco|electropop|synth/i, "Dance & electronic"],
  [/jazz|blues|swing|bossa nova/i, "Jazz & blues"],
  [/classical|opera|baroque|orchestral|musical theatre|show tune/i, "Classical & stage"],
  [/bollywood|filmi|indian|bhangra|ghazal|carnatic|hindustani/i, "Indian"],
  [/pop|teen|bubblegum|adult contemporary|ballad/i, "Pop"],
];

export function genreBuckets(labels: string[]): string[] {
  const out: string[] = [];
  for (const l of labels) {
    const hit = GENRES.find(([re]) => re.test(l))?.[1];
    if (hit && !out.includes(hit)) out.push(hit);
    if (out.length === 3) break;
  }
  return out;
}

/* ---------- Gender ---------- */

const GENDER: Record<string, string> = { Q6581097: "men", Q6581072: "women", Q2449503: "men", Q1052281: "women" };
export const genderTag = (qids: string[]) => qids.map((q) => GENDER[q]).find(Boolean) ?? null;

/* ---------- Never in the game ---------- */

/** Occupations that keep anyone out of every Guess section, by their Wikidata label. */
export const EXCLUDED_JOB = /porn|erotic|adult film|av actress|av idol|onlyfans|camgirl|webcam model|glamour model|escort|sex worker/i;
