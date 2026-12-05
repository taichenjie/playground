import { guess, hint, nicheFor, report, reveal } from "@/features/guess/server";
import { setupFor } from "@/features/guess/setups";

/**
 * POST /api/guess/clue  (every body also has `section` and the round's filters as `query`)
 *   { id, action: "guess", guess: "taylor swift", seconds, hint, step?, pick? }  → { correct, forgiven, clue? }
 *   { id, action: "hint" }                                          → { label, initials }
 *   { id, action: "reveal", missed?: true, seconds, hint }          → { clue }
 *   { id, action: "report" }                                        → { ok }
 * Answers are checked here so the browser never holds the names in advance.
 * Correct answers and misses feed each photo's difficulty ratings: overall,
 * and in the niche the round's filters make. Plays picked from four names
 * (`pick: true`) don't, as picking is much easier than naming.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const setup = setupFor(typeof body.section === "string" ? body.section : "");
  if (!setup) return Response.json({ error: "Unknown section" }, { status: 404 });
  const id = typeof body.id === "string" ? body.id : "";
  // `step`: in a photo ladder (Guess the Country), the photo on screen when the clue ended.
  const play = { seconds: Number(body.seconds) || 0, hint: body.hint === true, niche: nicheFor(setup, body.query), step: Number(body.step) || undefined, pick: body.pick === true };
  const result =
    body.action === "guess"
      ? await guess(setup, id, typeof body.guess === "string" ? body.guess : "", play)
      : body.action === "hint"
        ? await hint(setup, id)
        : body.action === "reveal"
          ? await reveal(setup, id, body.missed === true, play)
          : body.action === "report"
            ? await report(setup, id)
            : undefined;
  if (result === undefined) return Response.json({ error: "Unknown action" }, { status: 400 });
  if (result === null) return Response.json({ error: "Unknown clue" }, { status: 404 });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
