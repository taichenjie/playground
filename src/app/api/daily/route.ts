import { serverPuzzle } from "@/features/guess/server";
import { dailyAnswers, dailyGuess, dailyPictures } from "@/features/guess-daily/server";
import { DAILY } from "@/features/guess-daily/logic";

/**
 * POST /api/daily
 *   { action: "pictures", day: 12 }                          today's six: photo keys, topics and answer shapes
 *   { action: "guess", day: 12, slot: 3, typed: "Messi" }    judges one try
 *   { action: "answers", day: 12 }                           every answer, once the player is done
 * Days more than one away from the server's date are refused, so tomorrow's
 * six can't be seen early. Tries and the clock are kept by the browser
 * (honour system).
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { action?: string; day?: number; slot?: number; typed?: unknown };
  const day = Number(body.day);
  if (!Number.isInteger(day) || day < 1 || Math.abs(day - serverPuzzle()) > 1) {
    return Response.json({ error: "That day isn’t available" }, { status: 400 });
  }
  if (body.action === "pictures") return Response.json({ pictures: await dailyPictures(day) });
  if (body.action === "answers") return Response.json({ answers: await dailyAnswers(day) });
  if (body.action === "guess") {
    const slot = Number(body.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot >= DAILY.pictures || typeof body.typed !== "string") {
      return Response.json({ error: "Bad guess" }, { status: 400 });
    }
    const out = await dailyGuess(day, slot, body.typed);
    return out ? Response.json(out) : Response.json({ error: "Unknown picture" }, { status: 404 });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}
