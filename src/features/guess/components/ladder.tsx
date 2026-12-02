"use client";

import { motion } from "motion/react";
import type { StepPhoto } from "../logic";
import { clueUrl } from "../media";

/** What each kind of ladder photo is called once the answer is out. */
export const KIND_LABEL: Record<string, string> = {
  street: "Street",
  nature: "Nature",
  food: "Food",
  culture: "Culture",
  landmark: "Landmark",
  flag: "Flag",
  map: "Map",
  money: "Money",
};

/**
 * The row of photo slots under a ladder clue (Guess the Country): photos
 * already shown can be tapped to look at again, the next one counts down,
 * later ones wait. Once the clue is over every photo shows, with its kind.
 */
export function LadderStrip({
  images,
  slots,
  step,
  viewing,
  onView,
  secondsToNext,
  revealed,
}: {
  /** Photo keys in order. */
  images: string[];
  /** Steps in the ladder (normally 4). */
  slots: number;
  /** The photo on screen now (1 = the first); all of them once revealed. */
  step: number;
  /** The photo shown large (0-based). */
  viewing: number;
  onView: (i: number) => void;
  /** Seconds until the next photo joins, or null at the last one. */
  secondsToNext: number | null;
  /** Once the clue is over: each photo's kind and credit. */
  revealed?: StepPhoto[];
}) {
  return (
    <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${slots}, minmax(0, 1fr))` }}>
      {Array.from({ length: slots }, (_, i) => {
        const open = revealed ? i < images.length : i < step;
        const image = images[i];
        const kind = revealed?.[i]?.kind;
        if (!open || !image) {
          return (
            <div
              key={i}
              className="grid aspect-square place-items-center rounded-xl border-2 border-dashed border-ink bg-paper-deep font-display text-xs text-ink-soft"
              aria-label={`Photo ${i + 1}, not shown yet`}
            >
              {i === step && secondsToNext !== null ? `${Math.ceil(secondsToNext)}s` : i + 1}
            </div>
          );
        }
        return (
          <motion.button
            key={`${i}-${image}`}
            type="button"
            onClick={() => onView(i)}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            aria-label={`Look at photo ${i + 1}${kind ? ` (${KIND_LABEL[kind] ?? kind})` : ""}`}
            aria-pressed={viewing === i}
            className={`relative aspect-square overflow-hidden rounded-xl border-2 border-ink bg-ink ${viewing === i ? "ring-4 ring-pop" : ""}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={clueUrl(image)} alt="" draggable={false} className="size-full object-cover select-none" />
            <span className="absolute top-1 left-1 rounded-full border border-ink bg-paper px-1.5 font-mono text-[9px] font-bold">
              {kind ? (KIND_LABEL[kind] ?? kind) : i + 1}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}
