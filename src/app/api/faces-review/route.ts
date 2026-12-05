import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { clearReports, clueReviews } from "@/lib/guess/db";
import { SECTION, clueIdFor, syncFaces, type StoredFace } from "@/features/whos-that/library";
import { libraryDb, pageViews, storedFaces } from "@/features/guess/source";

/*
 * Development-only endpoint behind the /guess/review page. Lists every
 * face with its automatic photo-check result and player reports, and saves
 * a person's decisions into faces.json:
 *   allow  play it even though a check failed (also clears player reports)
 *   reject never play it
 *   reset  no decision: the automatic checks decide
 * Returns 404 in production builds.
 */

const FILE = join(process.cwd(), "src", "features", "whos-that", "faces.json");
const dev = process.env.NODE_ENV === "development";

export type ReviewFace = Pick<StoredFace, "id" | "name" | "aliases" | "category" | "korean" | "image" | "credit" | "status"> & {
  clueId: string;
  /** Whether the game shows this photo right now. */
  playing: boolean;
  check: "passed" | "failed" | "unchecked";
  failures: string[];
  reports: number;
  plays: number;
};

export async function GET() {
  if (!dev) return new Response("Not found", { status: 404 });
  const db = libraryDb();
  const reviews = clueReviews(db, SECTION);
  const faces: ReviewFace[] = storedFaces().map((f) => {
    const clueId = clueIdFor(f.image);
    const r = reviews.get(clueId);
    const passed = r?.quality.passed;
    return {
      id: f.id,
      name: f.name,
      aliases: f.aliases,
      category: f.category,
      korean: f.korean,
      image: f.image,
      credit: f.credit,
      status: f.status,
      clueId,
      playing: r?.status === "approved" || r?.status === "auto_ok",
      check: passed === true ? "passed" : passed === false ? "failed" : "unchecked",
      failures: r?.quality.failures ?? [],
      reports: r?.reports ?? 0,
      plays: r?.plays ?? 0,
    };
  });
  return Response.json(faces, { headers: { "Cache-Control": "no-store" } });
}

type Action = "allow" | "reject" | "reset";
const STATUS: Record<Action, StoredFace["status"]> = { allow: "allowed", reject: "rejected", reset: "unreviewed" };

export async function POST(request: Request) {
  if (!dev) return new Response("Not found", { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { updates?: { id: string; action: Action }[] };
  const updates = new Map((body.updates ?? []).filter((u) => u.action in STATUS).map((u) => [u.id, u.action]));
  const faces = storedFaces().map((f) => ({ ...f }));
  const db = libraryDb();
  for (const f of faces) {
    const action = updates.get(f.id);
    if (!action) continue;
    f.status = STATUS[action];
    if (action === "allow") clearReports(db, clueIdFor(f.image));
  }
  writeFileSync(FILE, `${JSON.stringify(faces, null, 1)}\n`);
  syncFaces(db, faces, false, pageViews());
  return Response.json({ ok: true, updated: updates.size });
}
