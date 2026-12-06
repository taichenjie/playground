"use client";

import { albumCount } from "@/features/guess/album";
import type { GuessSlug } from "@/features/guess/setups";
import { useHydrated } from "@/lib/use-hydrated";

/** A topic tile's small line: the Album count once there is one, else the topic's own line. */
export function AlbumLine({ slug, fallback }: { slug: GuessSlug; fallback: string }) {
  const hydrated = useHydrated();
  const n = hydrated ? albumCount(slug) : 0;
  return <span className="font-mono text-[11px] font-bold">{n > 0 ? `Album · ${n} named` : fallback}</span>;
}
