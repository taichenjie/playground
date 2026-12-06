"use client";

import { loadPractice } from "@/features/guess/components/saved";
import { roundsLeft, roundsLeftLabel } from "@/features/guess/practice";
import { useDailyPuzzle } from "@/lib/use-daily-puzzle";
import { useHydrated } from "@/lib/use-hydrated";

/** "2 of 3 free rounds left today", once the browser knows. */
export function FreeRounds() {
  const hydrated = useHydrated();
  const day = useDailyPuzzle();
  if (!hydrated || day === null) return null;
  return <p className="text-sm font-semibold">{roundsLeftLabel(roundsLeft(loadPractice(), day))}</p>;
}
