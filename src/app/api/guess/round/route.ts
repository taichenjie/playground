import { parseAnswerMode, parseChallenge, parseChoice } from "@/features/guess/logic";
import { challengeRound, dailyClues, freeRound, serverPuzzle } from "@/features/guess/server";
import { setupFor } from "@/features/guess/setups";

/**
 * POST /api/guess/round
 *   { section: "faces", mode: "daily", day: 12 }                              today's shared ten
 *   { section: "faces", mode: "free", query: "sport=Football", seen: [...] }  a fresh random ten
 *   { section: "faces", mode: "challenge", query: "sport=Football&vs=a.b.c" } a challenge link's exact set
 * Free play with `answer: "pick"`, or a challenge whose query has `ans=pick`,
 * also gives each clue four names to pick from (`options`).
 * Returns photo keys only. Daily days more than one away from the server's
 * date are refused, so tomorrow's set can't be peeked at early.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { section?: string; mode?: string; day?: number; query?: string; seen?: unknown; answer?: unknown };
  const setup = setupFor(String(body.section ?? ""));
  if (!setup) return Response.json({ error: "Unknown section" }, { status: 404 });
  const q = new URLSearchParams(String(body.query ?? ""));
  if (body.mode === "daily") {
    const day = Number(body.day);
    if (!Number.isInteger(day) || Math.abs(day - serverPuzzle()) > 1) {
      return Response.json({ error: "That day isn’t available" }, { status: 400 });
    }
    return Response.json({ clues: await dailyClues(setup, day) });
  }
  if (body.mode === "free") {
    const seen = Array.isArray(body.seen) ? body.seen.filter((s): s is string => typeof s === "string").slice(-150) : [];
    return Response.json(await freeRound(setup, parseChoice(setup, q), seen, parseAnswerMode(body.answer)));
  }
  if (body.mode === "challenge") {
    const challenge = parseChallenge(q);
    if (!challenge) return Response.json({ error: "That challenge link is broken" }, { status: 400 });
    return Response.json(await challengeRound(setup, challenge, parseChoice(setup, q)));
  }
  return Response.json({ error: "Unknown mode" }, { status: 400 });
}
