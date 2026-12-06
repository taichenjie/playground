import Link from "next/link";
import { AlbumLine } from "./album-line";
import { GUESS_SLUGS, SETUPS, type GuessSlug } from "@/features/guess/setups";

/** One short line under each topic's name. */
const LINE: Record<GuessSlug, string> = {
  faces: "Athletes, stars, creators",
  country: "From photo clues",
  food: "Dishes of the world",
  animal: "Wild, sea and pets",
  object: "Everyday things",
  brand: "Logos without letters",
};

/** The six Guess topics as big tiles, one tap to each topic page. */
export function TopicGrid() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      {GUESS_SLUGS.map((slug) => (
        <li key={slug}>
          <Link
            href={`/guess/${slug}`}
            className={`brut-sm press flex h-24 flex-col justify-between rounded-2xl p-3 sm:h-28 sm:p-4 ${SETUPS[slug].bg}`}
          >
            <span className="text-lg font-extrabold sm:text-xl">{SETUPS[slug].short}</span>
            <AlbumLine slug={slug} fallback={LINE[slug]} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
