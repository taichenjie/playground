import { guess, hint, report, reveal } from "@/features/whos-that/server";

/**
 * POST /api/whos-that/face
 *   { id, action: "guess", guess: "taylor swift", seconds, hint }  → { correct, forgiven, face? }
 *   { id, action: "hint" }                                          → { category, initials }
 *   { id, action: "reveal", missed?: true, seconds, hint }          → { face }
 *   { id, action: "report" }                                        → { ok }
 * Answers are checked here so the browser never holds the names in advance.
 * Correct answers and misses feed each photo's difficulty rating.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id : "";
  const play = { seconds: Number(body.seconds) || 0, hint: body.hint === true };
  const result =
    body.action === "guess"
      ? guess(id, typeof body.guess === "string" ? body.guess : "", play)
      : body.action === "hint"
        ? hint(id)
        : body.action === "reveal"
          ? reveal(id, body.missed === true, play)
          : body.action === "report"
            ? report(id)
            : undefined;
  if (result === undefined) return Response.json({ error: "Unknown action" }, { status: 400 });
  if (result === null) return Response.json({ error: "Unknown face" }, { status: 404 });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
