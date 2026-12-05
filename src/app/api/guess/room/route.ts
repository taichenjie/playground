import { clockFor, describe, parseChoice } from "@/features/guess/logic";
import { MIN_CLUES } from "@/features/guess/room/logic";
import { roomRound } from "@/features/guess/server";
import { plural, setupFor } from "@/features/guess/setups";

/**
 * POST /api/guess/room  { section: "faces", query: "sport=Football" }  → { code }
 * Makes a live room: picks its photos here (the answers live in this
 * server's database) and hands them to the rooms server, which phones then
 * join by code. The rooms server only accepts rooms from this server.
 *
 * ROOMS_URL is where this server reaches the rooms server; locally that's
 * `npm run rooms` on port 8787.
 */
const ROOMS_URL = (process.env.ROOMS_URL ?? "http://127.0.0.1:8787").replace(/\/+$/, "");
const ROOMS_SECRET = process.env.ROOMS_SECRET ?? (process.env.NODE_ENV === "development" ? "local-dev-only" : "");

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { section?: string; query?: string };
  const setup = setupFor(String(body.section ?? ""));
  if (!setup) return Response.json({ error: "Unknown section" }, { status: 404 });
  if (!ROOMS_SECRET) return Response.json({ error: "Live rooms aren’t set up here yet" }, { status: 503 });

  const choice = parseChoice(setup, new URLSearchParams(String(body.query ?? "")));
  const { clues, names } = await roomRound(setup, choice);
  if (clues.length < MIN_CLUES) return Response.json({ error: `Not enough ${plural(setup)} for this mix` }, { status: 400 });

  try {
    const res = await fetch(`${ROOMS_URL}/rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-rooms-secret": ROOMS_SECRET },
      body: JSON.stringify({ section: setup.slug, label: describe(setup, choice), clues, names, clueMs: clockFor(setup) * 1000 }),
      cache: "no-store",
    });
    const data = (await res.json()) as { code?: string; error?: string };
    if (!res.ok || !data.code) return Response.json({ error: data.error ?? "Couldn’t make a room" }, { status: 502 });
    return Response.json({ code: data.code }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The rooms server isn’t running (npm run rooms)" }, { status: 503 });
  }
}
