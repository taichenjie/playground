"use client";

import { useEffect, useState } from "react";
import type { LevelCheckFace } from "@/app/api/levels-check/route";
import { LEVEL_LABEL, PICTURE_LEVELS, REACHES, REACH_LABEL, type PictureLevel, type Reach } from "@/lib/guess/levels";
import { CATEGORY_LABEL, type Category } from "../../whos-that/logic.ts";
import { clueUrl } from "../media.ts";

/** Faces per batch: small enough to finish on a phone in a minute. */
const BATCH = 10;

const LEVEL_BG: Record<PictureLevel, string> = { easy: "bg-sports", medium: "bg-daily", hard: "bg-casino" };

type Draft = { level: PictureLevel; reach: Reach };

/**
 * Hand-checking the level and region tag of the Faces that start Easy or
 * Medium, ten at a time, best known first. Each face shows what it's set to;
 * tap to change it, then save the batch: every face in it counts as checked.
 */
export function LevelCheck() {
  const [faces, setFaces] = useState<LevelCheckFace[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [view, setView] = useState<"todo" | "done">("todo");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    fetch("/api/levels-check")
      .then((r) => r.json())
      .then((data: LevelCheckFace[]) => {
        setFaces(data);
        setDrafts({});
      })
      .catch(() => setError("Couldn't load the faces. Is the dev server running?"));
  useEffect(() => {
    load();
  }, []);

  if (error) return <p className="p-10 text-center font-bold">{error}</p>;
  if (!faces) return <p className="p-10 text-center font-mono">Loading faces…</p>;

  const todo = faces.filter((f) => !f.checked);
  const done = faces.filter((f) => f.checked);
  const batch = todo.slice(0, BATCH);
  const draftOf = (f: LevelCheckFace): Draft => drafts[f.id] ?? { level: f.level, reach: f.reach };
  const change = (f: LevelCheckFace, d: Partial<Draft>) => setDrafts((all) => ({ ...all, [f.id]: { ...draftOf(f), ...d } }));

  const save = async (updates: { id: string; level?: PictureLevel; reach?: Reach; undo?: boolean }[]) => {
    setSaving(true);
    const res = await fetch("/api/levels-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ updates }) });
    setSaving(false);
    if (!res.ok) return setError("Saving failed. Is the dev server running?");
    window.scrollTo({ top: 0 });
    load();
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <h1 className="wide text-2xl font-black uppercase">Check levels</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        Faces that start <b>Easy</b> or <b>Medium</b>, best known first. Easy means almost everyone could name them; Hard means only fans could.
        <b> Global</b> means known around the world; otherwise pick where they’re mostly known. Fix any that are wrong, then save the batch.
      </p>
      <div className="mt-3 h-3 overflow-hidden rounded-full border-2 border-ink bg-paper">
        <div className="h-full bg-sports" style={{ width: `${faces.length ? (done.length / faces.length) * 100 : 0}%` }} />
      </div>
      <p className="mt-1 font-mono text-xs font-bold">
        {done.length.toLocaleString()} of {faces.length.toLocaleString()} checked
      </p>

      <div className="mt-4 flex gap-2">
        {(["todo", "done"] as const).map((v) => (
          <button key={v} type="button" onClick={() => setView(v)} className={`brut-sm rounded-full px-3 py-1 text-xs font-extrabold ${view === v ? "bg-faces" : "bg-paper"}`}>
            {v === "todo" ? `To check ${todo.length}` : `Checked ${done.length}`}
          </button>
        ))}
      </div>

      {view === "todo" && batch.length === 0 && <p className="mt-10 text-center font-mono text-sm">All checked. 🎉</p>}

      <ul className="mt-4 flex flex-col gap-3">
        {(view === "todo" ? batch : done).map((f) => {
          const d = view === "todo" ? draftOf(f) : { level: f.level, reach: f.reach };
          const changed = d.level !== f.auto.level || d.reach !== f.auto.reach;
          return (
            <li key={f.id} className="brut flex gap-3 overflow-hidden rounded-2xl bg-paper p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={clueUrl(f.image)} alt={f.name} className="size-24 shrink-0 rounded-xl border-2 border-ink object-cover object-top" loading="lazy" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <p className="font-display text-sm leading-tight">{f.name}</p>
                <p className="font-mono text-[10px] font-bold text-ink-soft">
                  {CATEGORY_LABEL[f.category as Category] ?? f.category}
                  {f.country ? ` · ${f.country.toUpperCase()}` : ""} · fame {f.fame}
                  {changed ? " · changed" : ""}
                </p>
                {view === "todo" ? (
                  <>
                    <div className="flex gap-1">
                      {PICTURE_LEVELS.map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => change(f, { level: l })}
                          className={`brut-sm flex-1 rounded-full py-1 text-xs font-extrabold ${d.level === l ? LEVEL_BG[l] : "bg-paper opacity-60"}`}
                        >
                          {LEVEL_LABEL[l]}
                        </button>
                      ))}
                    </div>
                    <select
                      value={d.reach}
                      onChange={(e) => change(f, { reach: e.target.value as Reach })}
                      aria-label={`Where ${f.name} is known`}
                      className="brut-sm rounded-full bg-paper px-3 py-1 text-xs font-bold"
                    >
                      {REACHES.map((r) => (
                        <option key={r} value={r}>
                          {r === "global" ? "Global (known worldwide)" : `Mostly ${REACH_LABEL[r]}`}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full border-2 border-ink px-2 py-0.5 text-xs font-extrabold ${LEVEL_BG[f.level]}`}>{LEVEL_LABEL[f.level]}</span>
                    <span className="font-mono text-xs font-bold">{REACH_LABEL[f.reach]}</span>
                    <button type="button" disabled={saving} onClick={() => save([{ id: f.id, undo: true }])} className="brut-sm press ml-auto rounded-full bg-paper px-3 py-0.5 text-xs font-extrabold">
                      ↶ Undo
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {view === "todo" && batch.length > 0 && (
        <button
          type="button"
          disabled={saving}
          onClick={() => save(batch.map((f) => ({ id: f.id, ...draftOf(f) })))}
          className="brut press sticky bottom-4 mt-5 w-full rounded-full bg-sports py-3 font-extrabold"
        >
          {saving ? "Saving…" : `✓ Save these ${batch.length}`}
        </button>
      )}
    </div>
  );
}
