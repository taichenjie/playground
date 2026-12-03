import "server-only";
import { judge } from "@/lib/guess/judge";
import {
  dailyAnswer,
  dailyCandidates,
  type DailyCandidate,
} from "@/features/guess/server";
import type { GuessSlug } from "@/features/guess/setups";
import { shiftLevel } from "@/lib/guess/levels";
import {
  COUNTRY_KINDS,
  DAILY_KIND_SHIFT,
  TOPICS,
  answerShape,
  letterFeedback,
  pickDaily,
  plainName,
  themeFor,
  topicLabel,
  type DailyPicture,
  type DailyTheme,
  type Picked,
  type Topic,
} from "./logic";

/*
 * The Pixiq Daily on the server. The browser gets each picture's photo key,
 * its topic and the shape of its answer, never the name: tries are judged
 * here, and the answers come back once the Daily is over.
 */

/** Today's six with their sections, worked out once per day per server process (from the libraries as they were then). */
const cache = new Map<number, Picked<DailyCandidate>[]>();

function picks(day: number): Picked<DailyCandidate>[] {
  const hit = cache.get(day);
  if (hit && process.env.NODE_ENV !== "development") return hit;
  const pools: Partial<Record<Topic, DailyCandidate[]>> = {};
  for (const t of TOPICS) {
    const seen = new Set<string>();
    pools[t.id] = t.sections
      .flatMap((s) =>
        dailyCandidates(
          s as GuessSlug,
          t.id === "country" ? COUNTRY_KINDS : undefined,
        ),
      )
      .filter((x) => !seen.has(x.id) && seen.add(x.id))
      .map((x) =>
        DAILY_KIND_SHIFT[x.kind]
          ? { ...x, level: shiftLevel(x.level, DAILY_KIND_SHIFT[x.kind]) }
          : x,
      );
  }
  const out = pickDaily(
    pools,
    day,
    themeFor(day) as DailyTheme<DailyCandidate> | null,
  );
  cache.set(day, out);
  // Keep yesterday, today and tomorrow (time zones) at most.
  for (const d of cache.keys()) if (Math.abs(d - day) > 2) cache.delete(d);
  return out;
}

const answerOf = (x: Picked<DailyCandidate>) => dailyAnswer(x.section, x.id);

/** Today's six as the browser sees them, easy to hard. */
export function dailyPictures(day: number): DailyPicture[] {
  return picks(day).flatMap((x, slot) => {
    const a = answerOf(x);
    if (!a) return [];
    return [
      {
        slot,
        topic: x.topic,
        label: topicLabel(x.topic),
        image: x.image,
        shape: answerShape(a.name),
        ...(x.logo ? { logo: true as const } : {}),
      },
    ];
  });
}

/** Judges one try. Right: the answer's name. Wrong: letter feedback against the answer. */
export function dailyGuess(day: number, slot: number, typed: string) {
  const x = picks(day)[slot];
  const a = x && answerOf(x);
  if (!a) return null;
  const text = typed.slice(0, 80);
  const verdict = judge(
    text,
    { id: a.answerId, name: a.name, aliases: a.aliases },
    a.everyone,
  );
  if (verdict.correct)
    return { correct: true as const, name: plainName(a.name) };
  return { correct: false as const, feedback: letterFeedback(text, a.name) };
}

/** Every answer of the day, with its tag and photo credit, for the results. */
export function dailyAnswers(day: number) {
  return picks(day).flatMap((x, slot) => {
    const a = answerOf(x);
    return a
      ? [{ slot, name: plainName(a.name), tag: a.tag, credit: a.credit }]
      : [];
  });
}
