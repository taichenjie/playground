"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReviewObjectPhoto } from "@/app/api/objects-review/route";
import { GameHeader } from "@/components/games/game-header";
import { clueUrl } from "@/features/guess/media";
import { CATEGORIES } from "../categories";

type Action = "allow" | "reject" | "reset";
type Show = "all" | "failed" | "reported" | "rejected";

/**
 * Guess the Object's photo review (development only). Every photo with the
 * close-up the zoom starts on, so a wrong picture (meat on a cutting board,
 * a drawing, a shelf of things) can be taken out with one tap.
 */
export function ObjectReview() {
  const [photos, setPhotos] = useState<ReviewObjectPhoto[] | null>(null);
  const [show, setShow] = useState<Show>("all");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () =>
    fetch("/api/objects-review")
      .then((r) => r.json())
      .then(setPhotos)
      .catch(() => setPhotos([]));
  useEffect(() => {
    load();
  }, []);

  const act = async (id: string, action: Action) => {
    setBusy(true);
    await fetch("/api/objects-review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ updates: [{ id, action }] }) });
    await load();
    setBusy(false);
  };

  const list = useMemo(
    () =>
      (photos ?? []).filter(
        (p) =>
          (!category || p.categories.includes(category)) &&
          (show === "all"
            ? p.status !== "rejected"
            : show === "failed"
              ? !p.checks.passed && p.status === "unreviewed"
              : show === "reported"
                ? p.reports > 0
                : p.status === "rejected"),
      ),
    [photos, show, category],
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pt-6 pb-10 sm:px-6">
      <GameHeader title="Review object photos" backHref="/guess/object" backLabel="Guess the Object" />
      <p className="max-w-3xl text-sm font-medium">
        Each photo shows the close-up the round starts on, then the whole photo. Reject anything that isn’t clearly the named thing, is a drawing, or shows
        lots of other things. Decisions are saved into src/features/object/photos.json.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "failed", "reported", "rejected"] as Show[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setShow(s)}
            aria-pressed={show === s}
            className={`brut-sm press rounded-full px-3.5 py-1.5 text-sm font-extrabold ${show === s ? "bg-ink text-paper" : "bg-paper"}`}
          >
            {s === "all" ? "In play" : s === "failed" ? "Failed checks" : s === "reported" ? "Reported" : "Rejected"}
          </button>
        ))}
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="brut-sm rounded-full bg-paper px-3 py-1.5 text-sm font-bold">
          <option value="">Every category</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <span className="font-mono text-xs font-bold">{photos ? `${list.length} photos` : "Loading…"}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {list.map((p) => (
          <div key={p.id} className="brut-sm overflow-hidden rounded-2xl bg-paper">
            <div className="grid grid-cols-2">
              <div className="aspect-square overflow-hidden bg-ink">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={clueUrl(p.image)} alt="" className="size-full object-cover" style={{ transform: "scale(4.5)", transformOrigin: `${p.focus[0] * 100}% ${p.focus[1] * 100}%` }} />
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={clueUrl(p.image)} alt={p.name} className="aspect-square size-full bg-ink object-cover" />
            </div>
            <div className="p-2.5">
              <p className="font-display text-sm">{p.name}</p>
              <p className="font-mono text-[10px] text-ink-soft">
                {p.checks.passed ? "checks passed" : `failed: ${p.checks.failures.join(", ")}`}
                {p.reports > 0 && ` · ${p.reports} reports`}
                {p.status !== "unreviewed" && ` · ${p.status}`}
              </p>
              <div className="mt-2 flex gap-1.5">
                {p.status !== "rejected" && (
                  <button type="button" disabled={busy} onClick={() => act(p.id, "reject")} className="brut-sm press rounded-full bg-casino px-3 py-1 text-xs font-extrabold">
                    Reject
                  </button>
                )}
                {(!p.playing || p.reports > 0) && p.status !== "rejected" && (
                  <button type="button" disabled={busy} onClick={() => act(p.id, "allow")} className="brut-sm press rounded-full bg-sports px-3 py-1 text-xs font-extrabold">
                    Allow
                  </button>
                )}
                {p.status !== "unreviewed" && (
                  <button type="button" disabled={busy} onClick={() => act(p.id, "reset")} className="brut-sm press rounded-full bg-paper px-3 py-1 text-xs font-extrabold">
                    Undo
                  </button>
                )}
                <a href={p.credit.source} target="_blank" rel="noreferrer" className="ml-auto self-center font-mono text-[10px] underline">
                  source
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
