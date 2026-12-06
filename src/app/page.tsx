import Link from "next/link";
import { DailyCard } from "@/components/home/daily-card";
import { FreeRounds } from "@/components/home/free-rounds";
import { TopicGrid } from "@/components/home/topic-grid";

/** The hub: today's Daily, the six topics, then friends. Two taps to a picture. */
export default function HomePage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-9 px-4 pt-5 sm:px-6 sm:pt-10">
      <DailyCard />

      <section aria-labelledby="topics-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="topics-heading" className="font-display text-xl sm:text-2xl">
            Pick a topic
          </h2>
          <FreeRounds />
        </div>
        <TopicGrid />
      </section>

      <section aria-labelledby="friends-heading" className="brut-sm flex flex-col gap-3 rounded-2xl bg-paper p-4 sm:p-5">
        <h2 id="friends-heading" className="font-display text-xl">
          Play with friends
        </h2>
        <p className="text-sm text-ink-soft">
          Live rooms for up to 8. Same picture, same moment, fastest right answer scores. Start one from any topic, or join with a code.
        </p>
        <Link href="/guess/room" className="press w-fit rounded-full border-2 border-ink bg-paper px-5 py-2.5 font-extrabold">
          Join with a code
        </Link>
      </section>
    </div>
  );
}
