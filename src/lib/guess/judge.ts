/*
 * Judging typed answers, shared by every Guess section. Players type the
 * answer in full; small typos are forgiven. Pure, no browser or server APIs.
 */

/** Anything with a name that can be guessed: a person, a dish, a country. */
export type Named = { id: string; name: string; aliases: string[] };

/** Lower-case, no accents, no punctuation or spaces: "Beyoncé" → "beyonce", "O'Neal" → "oneal". Hangul is split into letters. */
export function normalize(s: string) {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Words of a name, each normalized: "Son Heung-min (footballer)" → ["son", "heungmin"]. */
export const words = (s: string) =>
  s
    .replace(/\(.*?\)/g, " ")
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);

/** Edit distance where a swap of two neighbouring letters counts as one slip. */
export function slips(a: string, b: string) {
  const m = a.length;
  const n = b.length;
  // Never below the length gap; past 6 (more than any allowance) the exact figure doesn't matter.
  if (Math.abs(m - n) > 6) return Math.abs(m - n);
  let prev2: number[] = [];
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[n];
}

const JAMO = /[ᄀ-ᇿ]/;
/**
 * Slips allowed in one word of a name: none up to 4 letters, 1 up to 7,
 * 2 beyond. Hangul names allow one slipped letter from three syllables up.
 */
export function allowance(word: string) {
  if (JAMO.test(word)) return (word.match(/[ᄀ-ᄒ]/g)?.length ?? 0) >= 3 ? 1 : 0;
  return word.length <= 4 ? 0 : word.length <= 7 ? 1 : 2;
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1 || xs.length > 3) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/**
 * Slips between a guess and one accepted form of a name, or Infinity if the
 * guess doesn't cover the whole name. Words may come in any order ("Taemin Lee"),
 * and spacing doesn't matter ("heungmin" / "heung min").
 */
export function distance(guess: string[], form: string[], limit = true) {
  if (!guess.length || !form.length) return Infinity;
  let best = Infinity;
  const allowed = form.reduce((s, w) => s + allowance(w), 0);
  for (const order of permutations(form)) {
    if (guess.length === order.length) {
      let d = 0;
      for (let i = 0; i < order.length && d < Infinity; i++) {
        const s = slips(guess[i], order[i]);
        d = limit && s > allowance(order[i]) ? Infinity : d + s;
      }
      best = Math.min(best, d);
    }
    // Spacing differs ("heungmin" vs "heung min"): compare the whole name instead.
    if (guess.length !== order.length || !limit) {
      const s = slips(guess.join(""), order.join(""));
      if (!limit || s <= allowed) best = Math.min(best, s);
    }
  }
  return best;
}

const forms = (f: Pick<Named, "name" | "aliases">) => [f.name, ...f.aliases].map(words).filter((w) => w.length > 0);

export type Verdict = { correct: boolean; forgiven: boolean };

/**
 * Judges a typed answer. It must name the whole answer (full name, stage
 * name, another language's name or a listed nickname); small typos are
 * forgiven, but not when the guess is as close to another answer in the library.
 */
export function judge(guess: string, face: Named, everyone: Named[] = []): Verdict {
  const g = words(guess);
  if (!g.length) return { correct: false, forgiven: false };
  const d = Math.min(...forms(face).map((form) => distance(g, form)));
  if (d === 0) return { correct: true, forgiven: false };
  if (d === Infinity) return { correct: false, forgiven: false };
  for (const other of everyone) {
    if (other.id === face.id) continue;
    if (forms(other).some((form) => distance(g, form, false) <= d)) return { correct: false, forgiven: false };
  }
  return { correct: true, forgiven: true };
}

export const isCorrect = (guess: string, f: Named, everyone?: Named[]) =>
  judge(guess, f, everyone).correct;

export function initials(name: string) {
  return words(name.replace(/-/g, " "))
    .map((w) => `${w[0].toUpperCase()}.`)
    .join(" ");
}
