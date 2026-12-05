import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { clearReports, clueReviews } from "@/lib/guess/db";
import { SECTION, syncObjects, type ObjectPhoto } from "@/features/object/library";
import { OBJECTS } from "@/features/object/objects";
import { libraryDb, objectPhotos } from "@/features/guess/source";

/*
 * Development-only endpoint behind /guess/review/objects. Lists every
 * object photo with its automatic checks and player reports, and saves a
 * person's decisions into the object photos.json:
 *   allow  play it even though a check failed (also clears player reports)
 *   reject never play it (the wrong thing, a drawing, a confusing scene…)
 *   reset  no decision: the automatic checks decide
 * Returns 404 in production builds.
 */

const FILE = join(process.cwd(), "src", "features", "object", "photos.json");
const dev = process.env.NODE_ENV === "development";

export type ReviewObjectPhoto = Pick<ObjectPhoto, "id" | "object" | "image" | "focus" | "credit" | "status" | "checks"> & {
  name: string;
  categories: string[];
  /** Whether the game shows this photo right now. */
  playing: boolean;
  reports: number;
  plays: number;
};

export async function GET() {
  if (!dev) return new Response("Not found", { status: 404 });
  const reviews = clueReviews(libraryDb(), SECTION);
  const byId = new Map(OBJECTS.map((o) => [o.id, o]));
  const photos: ReviewObjectPhoto[] = objectPhotos().flatMap((p) => {
    const o = byId.get(p.object);
    if (!o) return [];
    const r = reviews.get(p.id);
    return [
      {
        id: p.id,
        object: p.object,
        image: p.image,
        focus: p.focus,
        credit: p.credit,
        status: p.status,
        checks: p.checks,
        name: o.name,
        categories: o.categories,
        playing: r?.status === "approved" || r?.status === "auto_ok",
        reports: r?.reports ?? 0,
        plays: r?.plays ?? 0,
      },
    ];
  });
  return Response.json(photos, { headers: { "Cache-Control": "no-store" } });
}

type Action = "allow" | "reject" | "reset";
const STATUS: Record<Action, ObjectPhoto["status"]> = { allow: "allowed", reject: "rejected", reset: "unreviewed" };

export async function POST(request: Request) {
  if (!dev) return new Response("Not found", { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { updates?: { id: string; action: Action }[] };
  const updates = new Map((body.updates ?? []).filter((u) => u.action in STATUS).map((u) => [u.id, u.action]));
  const photos = objectPhotos().map((p) => ({ ...p }));
  const db = libraryDb();
  for (const p of photos) {
    const action = updates.get(p.id);
    if (!action) continue;
    p.status = STATUS[action];
    if (action === "allow") clearReports(db, p.id);
  }
  writeFileSync(FILE, `${JSON.stringify(photos, null, 1)}\n`);
  syncObjects(db, photos);
  return Response.json({ ok: true, updated: updates.size });
}
