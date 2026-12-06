"use client";

import Link from "next/link";
import { DAILY } from "@/features/guess-daily/logic";
import { liveStreak, loadStore, rightCount } from "@/features/guess-daily/store";
import { useDailyPuzzle } from "@/lib/use-daily-puzzle";
import { useHydrated } from "@/lib/use-hydrated";

/**
 * The top of the home page: today's Pixiq Daily. Before playing it offers the
 * Daily; part-way it offers to carry on; once finished it shows the six
 * squares (filled for each one named) and links to the result.
 */
export function DailyCard() {
  const hydrated = useHydrated();
  const day = useDailyPuzzle();
  const store = hydrated ? loadStore() : null;
  const today = day !== null && store ? store.days[day] : undefined;
  const finished = Boolean(today?.finished);
  const right = today ? rightCount(today) : 0;
  const streak = day !== null && store ? liveStreak(store.streak, day) : 0;

  const action = finished ? "See your result" : today ? "Carry on" : "Play the Daily";
  const status = finished
    ? `${right} of ${DAILY.pictures} today`
    : streak > 0
      ? `Streak ${streak} day${streak === 1 ? "" : "s"}`
      : "Same six for everyone";

  return (
    <section aria-labelledby="daily-heading" className="brut flex items-center gap-4 rounded-[24px] bg-faces p-4 sm:gap-6 sm:p-6">
      <div className="grid w-24 shrink-0 grid-cols-3 gap-1 sm:w-32" aria-hidden>
        {Array.from({ length: DAILY.pictures }, (_, i) => (
          <span
            key={i}
            className={`aspect-square rounded-md border-2 border-ink ${today?.slots[i]?.solved ? "bg-ink" : "bg-paper"}`}
          />
        ))}
      </div>
      <div className="flex min-w-0 flex-col items-start gap-2">
        <p className="font-mono text-[11px] font-bold uppercase">
          Pixiq Daily{day !== null && ` #${day}`} · {DAILY.seconds / 60} min
        </p>
        <h1 id="daily-heading" className="font-display text-2xl leading-none sm:text-3xl">
          Today’s six
        </h1>
        <p className="text-sm font-semibold">{status}</p>
        <Link href="/daily" className="press rounded-full bg-ink px-5 py-2.5 font-extrabold text-paper">
          {action}
        </Link>
      </div>
    </section>
  );
}
