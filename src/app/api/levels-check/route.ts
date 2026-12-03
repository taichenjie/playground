import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { countryById } from "@/features/country/countries";
import { faceTags, type LevelOverrides } from "@/features/guess/levels";
import { levelOverrides, pageViews, storedFaces } from "@/features/guess/server";
import { isLevel, isReach, withOverride, type PictureLevel, type Reach } from "@/lib/guess/levels";

/*
 * Development-only endpoint behind the /guess/review/levels page, where a
 * person hand-checks the level of the Global Faces that start Easy or Medium
 * (the ones the Daily and default play lean on), one swipe each. Decisions save
 * into src/features/guess/levels.json, which is committed, so they survive
 * a new database. Returns 404 in production builds.
 */

const FILE = join(process.cwd(), "src", "features", "guess", "levels.json");
const dev = process.env.NODE_ENV === "development";
const continentOf = (iso: string) => countryById(iso)?.continent;

export type LevelCheckFace = {
  id: string;
  name: string;
  category: string;
  country?: string;
  image: string;
  fame: number;
  /** Daily English Wikipedia views, if fetched. */
  views?: number;
  /** What the automatic rules say. */
  auto: { level: PictureLevel; reach: Reach };
  /** What plays now: the automatic tags, or the hand check. */
  level: PictureLevel;
  reach: Reach;
  checked: boolean;
};

export async function GET() {
  if (!dev) return new Response("Not found", { status: 404 });
  const overrides = levelOverrides();
  const faces: LevelCheckFace[] = storedFaces()
    .filter((f) => f.status !== "rejected")
    .map((f) => {
      const auto = faceTags(f, continentOf, pageViews()[f.qid]);
      const o = overrides[f.id];
      return { id: f.id, name: f.name, category: f.category, country: f.country, image: f.image, fame: f.fame, views: pageViews()[f.qid], auto, ...withOverride(auto, o), checked: !!o?.checked };
    })
    // Only the Faces the Daily and default play lean on need a hand check: Global ones that start Easy or Medium. Best known first.
    .filter((f) => (f.auto.level !== "hard" && f.auto.reach === "global") || f.checked)
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0) || b.fame - a.fame || a.name.localeCompare(b.name));
  return Response.json(faces, { headers: { "Cache-Control": "no-store" } });
}

type Update = { id: string; level?: string; reach?: string; undo?: boolean };

/**
 * Saves a batch: each face is marked checked, keeping only the tags that
 * differ from the automatic ones. `undo` forgets a check.
 */
export async function POST(request: Request) {
  if (!dev) return new Response("Not found", { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { updates?: Update[] };
  const faces = new Map(storedFaces().map((f) => [f.id, f]));
  const next: LevelOverrides = { ...levelOverrides() };
  let saved = 0;
  for (const u of (body.updates ?? []).slice(0, 200)) {
    const f = faces.get(u.id);
    if (!f) continue;
    saved++;
    if (u.undo) {
      delete next[u.id];
      continue;
    }
    const auto = faceTags(f, continentOf, pageViews()[f.qid]);
    next[u.id] = {
      ...(isLevel(u.level) && u.level !== auto.level ? { level: u.level } : {}),
      ...(isReach(u.reach) && u.reach !== auto.reach ? { reach: u.reach } : {}),
      checked: true,
    };
  }
  const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(FILE, `${JSON.stringify(sorted, null, 1)}\n`);
  return Response.json({ ok: true, saved });
}
