import "server-only";
import { judge } from "@/lib/guess/judge";
import {
  dailyAnswer,
  dailyCandidates,
  type DailyCandidate,
} from "@/features/guess/server";
import type { GuessSlug } from "@/features/guess/setups";
import type { Revealed } from "@/features/guess/logic";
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

/**
 * Today's six with their sections, worked out once per day per server
 * process. They come from the library's own ratings (not learned ones), so
 * every copy of the server picks the same six.
 */
const cache = new Map<number, Promise<Picked<DailyCandidate>[]>>();

function picks(day: number): Promise<Picked<DailyCandidate>[]> {
  const hit = cache.get(day);
  if (hit && process.env.NODE_ENV !== "development") return hit;
  const out = pickFor(day);
  cache.set(day, out);
  out.catch(() => cache.delete(day));
  // Keep yesterday, today and tomorrow (time zones) at most.
  for (const d of cache.keys()) if (Math.abs(d - day) > 2) cache.delete(d);
  return out;
}

async function pickFor(day: number): Promise<Picked<DailyCandidate>[]> {
  const pools: Partial<Record<Topic, DailyCandidate[]>> = {};
  for (const t of TOPICS) {
    const seen = new Set<string>();
    const found = await Promise.all(
      t.sections.map((s) =>
        dailyCandidates(
          s as GuessSlug,
          t.id === "country" ? COUNTRY_KINDS : undefined,
        ),
      ),
    );
    pools[t.id] = found
      .flat()
      .filter((x) => !seen.has(x.id) && seen.add(x.id))
      .map((x) =>
        DAILY_KIND_SHIFT[x.kind]
          ? { ...x, level: shiftLevel(x.level, DAILY_KIND_SHIFT[x.kind]) }
          : x,
      );
  }
  return pickDaily(
    pools,
    day,
    themeFor(day) as DailyTheme<DailyCandidate> | null,
  );
}

const answerOf = (x: Picked<DailyCandidate>) => dailyAnswer(x.section, x.id);

/** Today's six as the browser sees them, easy to hard. */
export async function dailyPictures(day: number): Promise<DailyPicture[]> {
  const out: DailyPicture[] = [];
  for (const [slot, x] of (await picks(day)).entries()) {
    const a = await answerOf(x);
    if (!a) continue;
    out.push({
      slot,
      topic: x.topic,
      label: topicLabel(x.topic),
      image: x.image,
      shape: answerShape(a.name),
      ...(x.logo ? { logo: true as const } : {}),
    });
  }
  return out;
}

/** Judges one try. Right: the answer's name. Wrong: letter feedback against the answer. */
export async function dailyGuess(day: number, slot: number, typed: string) {
  const x = (await picks(day))[slot];
  const a = x && (await answerOf(x));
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
export async function dailyAnswers(day: number) {
  const out: { slot: number; name: string; tag: string; credit: Revealed["credit"] }[] = [];
  for (const [slot, x] of (await picks(day)).entries()) {
    const a = await answerOf(x);
    if (a) out.push({ slot, name: plainName(a.name), tag: a.tag, credit: a.credit });
  }
  return out;
}
