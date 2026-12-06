import type { Metadata } from "next";
import { FreeRounds } from "@/components/home/free-rounds";
import { TopicGrid } from "@/components/home/topic-grid";
import { getSection } from "@/features/sections";

const section = getSection("guess");

export const metadata: Metadata = {
  title: "Topics",
  description: section.description,
};

/** Every Guess topic, one tap each. */
export default function GuessPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 pt-5 sm:px-6 sm:pt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="font-display text-3xl sm:text-4xl">Pick a topic</h1>
        <FreeRounds />
      </div>
      <TopicGrid />
    </div>
  );
}
