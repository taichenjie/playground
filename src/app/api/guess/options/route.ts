import { options } from "@/features/guess/server";
import { setupFor } from "@/features/guess/setups";

/** GET /api/guess/options?section=athlete&sport=Football,Tennis&region=europe — pool sizes for each filter choice. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const setup = setupFor(q.get("section") ?? "");
  if (!setup) return Response.json({ error: "Unknown section" }, { status: 404 });
  return Response.json(await options(setup, q), { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } });
}
