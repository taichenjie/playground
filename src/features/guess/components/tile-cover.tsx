"use client";

import { TILE_GRID, tilesOpen } from "../logic";

/**
 * The tiles over a logo clue (Guess the Brand): a grid that lifts a few more
 * tiles each step. The logo underneath is never changed, only covered.
 * `step` 0 or below lifts nothing; past the last step, everything.
 */
export function TileCover({ id, step, steps }: { id: string; step: number; steps: number }) {
  const open = step > steps ? null : tilesOpen(id, Math.max(1, step), steps);
  return (
    <div className="pointer-events-none absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${TILE_GRID}, 1fr)` }} aria-hidden>
      {Array.from({ length: TILE_GRID * TILE_GRID }, (_, i) => (
        <span
          key={i}
          className="border border-paper/20 bg-ink transition-opacity duration-500"
          style={{ opacity: !open || (step >= 1 && open.has(i)) ? 0 : 1 }}
        />
      ))}
    </div>
  );
}
