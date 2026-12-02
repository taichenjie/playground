"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { ReviewFace } from "@/app/api/faces-review/route";
import { CATEGORY_LABEL, type Category } from "../logic.ts";
import { clueUrl as faceUrl } from "../../guess/media.ts";

type Tab = "attention" | "playing" | "out" | "allowed" | "rejected" | "all";

const TABS: { id: Tab; label: string; note: string }[] = [
  { id: "attention", label: "Needs a look", note: "Failed a check or reported by players, with no decision yet" },
  { id: "playing", label: "In play", note: "Shown in the game: passed the checks, or allowed by you" },
  { id: "out", label: "Out of play", note: "Not shown: failed, reported, rejected or unchecked" },
  { id: "allowed", label: "Allowed anyway", note: "You kept these despite a failed check" },
  { id: "rejected", label: "Rejected", note: "You took these out" },
  { id: "all", label: "All", note: "" },
];

const needsLook = (f: ReviewFace) => f.status === "unreviewed" && (f.check === "failed" || f.reports > 0);

function inTab(f: ReviewFace, tab: Tab) {
  switch (tab) {
    case "attention":
      return needsLook(f);
    case "playing":
      return f.playing;
    case "out":
      return !f.playing;
    case "allowed":
      return f.status === "allowed";
    case "rejected":
      return f.status === "rejected";
    default:
      return true;
  }
}

type Action = "allow" | "reject" | "reset";

/** Faces rendered at a time. */
const PAGE = 120;

/**
 * Reviewing the automatic photo checks. Photos that pass play without
 * anyone looking; this page is for the ones that failed or that players
 * reported, plus spot checks of what's in play.
 */
export function FaceReview() {
  const [faces, setFaces] = useState<ReviewFace[] | null>(null);
  const [tab, setTab] = useState<Tab>("attention");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  // Thousands of faces after an import: render a page at a time.
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    fetch("/api/faces-review")
      .then((r) => r.json())
      .then(setFaces)
      .catch(() => setError("Couldn't load the faces. Is the dev server running, and has `npm run faces` been run?"));
  useEffect(() => {
    load();
  }, []);

  const act = async (id: string, action: Action) => {
    const status = action === "allow" ? "allowed" : action === "reject" ? "rejected" : "unreviewed";
    setFaces((fs) => fs && fs.map((f) => (f.id === id ? { ...f, status, ...(action === "allow" ? { reports: 0 } : {}) } : f)));
    const res = await fetch("/api/faces-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ updates: [{ id, action }] }),
    });
    if (!res.ok) return setError("Saving failed. Is the dev server running?");
    load(); // refresh whether it's in play now
  };

  if (error) return <p className="p-10 text-center font-bold">{error}</p>;
  if (!faces) return <p className="p-10 text-center font-mono">Loading faces…</p>;

  const inCategory = (f: ReviewFace) => category === "all" || (category === "korean" ? f.korean : f.category === category);
  const q = search.trim().toLowerCase();
  const matches = faces.filter((f) => inTab(f, tab) && inCategory(f) && (!q || f.name.toLowerCase().includes(q)));
  const shown = matches.slice(0, limit);
  const count = (t: Tab) => faces.filter((f) => inTab(f, t) && inCategory(f)).length;
  const unchecked = faces.filter((f) => f.check === "unchecked" && f.status !== "rejected").length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="wide text-3xl font-black uppercase">Review photos</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-soft">
        Photos are checked automatically (one clear face, big enough, not covered, not blurred) and play without anyone looking.
        This page is for the ones that need a person: photos that failed a check, and photos players reported. <b>Allow anyway</b>{" "}
        keeps a photo in play despite a failed check, <b>Reject</b> takes it out for good, and <b>Undo</b> hands it back to the
        checks. Decisions save into <code className="font-mono">faces.json</code>. This page only exists while running locally.
      </p>
      {unchecked > 0 && (
        <p className="mt-3 w-fit rounded-xl border-2 border-dashed border-ink px-3 py-1.5 font-mono text-xs font-bold">
          {unchecked} photo{unchecked === 1 ? " hasn't" : "s haven't"} been checked yet and won’t play until you run{" "}
          <code>npm run photos:check</code>.
        </p>
      )}

      <div className="sticky top-16 z-20 mt-5 flex flex-wrap items-center gap-2 border-b-2 border-ink bg-paper/95 py-3 backdrop-blur">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            title={t.note}
            onClick={() => setTab(t.id)}
            className={`brut-sm rounded-full px-3 py-1 text-xs font-extrabold ${tab === t.id ? "bg-faces" : "bg-paper"}`}
          >
            {t.label} <span className="font-mono opacity-70">{count(t.id)}</span>
          </button>
        ))}
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="brut-sm rounded-full bg-paper px-3 py-1 text-xs font-bold">
          <option value="all">All categories</option>
          {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
          <option value="korean">Korean</option>
        </select>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Find a name…"
          aria-label="Find a name"
          className="brut-sm min-w-0 rounded-full bg-paper px-3 py-1 text-xs font-bold"
        />
      </div>

      {shown.length === 0 && (
        <p className="mt-10 text-center font-mono text-sm">{tab === "attention" ? "Nothing needs a look. 🎉" : "Nothing here."}</p>
      )}

      <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {shown.map((f) => (
          <motion.li
            key={f.id}
            layout
            className={`brut flex flex-col overflow-hidden rounded-2xl ${f.status === "rejected" ? "bg-casino/30" : f.playing ? "bg-paper" : "bg-paper-deep"}`}
          >
            <div className="relative">
              {/* Same square crop the game uses */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={faceUrl(f.image)}
                alt={f.name}
                className={`aspect-square w-full border-b-2 border-ink object-cover object-top ${f.playing ? "" : "opacity-75"}`}
                loading="lazy"
              />
              <span
                className={`absolute top-2 left-2 rounded-full border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold ${f.playing ? "bg-sports" : "bg-casino"}`}
              >
                {f.playing ? "In play" : "Out"}
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-1 p-3">
              <p className="font-display text-sm leading-tight">{f.name}</p>
              <p className="font-mono text-[10px] font-bold">
                {CATEGORY_LABEL[f.category as Category] ?? f.category}
                {f.korean ? " · Korean" : ""}
              </p>
              {f.check === "failed" && (
                <ul className="font-mono text-[10px] leading-snug font-bold text-[#c2321c]">
                  {f.failures.map((x) => (
                    <li key={x}>✗ {x}</li>
                  ))}
                </ul>
              )}
              {f.check === "passed" && <p className="font-mono text-[10px] font-bold text-[#1f7a45]">✓ Passed the checks</p>}
              {f.check === "unchecked" && <p className="font-mono text-[10px] font-bold">Not checked yet</p>}
              {f.reports > 0 && (
                <p className="font-mono text-[10px] font-bold text-[#c2321c]">
                  ⚑ Reported by players ×{f.reports}
                </p>
              )}
              {f.status !== "unreviewed" && (
                <p className="font-mono text-[10px] font-bold">Your decision: {f.status === "allowed" ? "allowed anyway" : "rejected"}</p>
              )}
              <a href={f.credit.source} target="_blank" rel="noreferrer" className="line-clamp-1 font-mono text-[10px] text-ink-soft underline">
                {f.credit.artist} · {f.credit.license}
              </a>
              <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                {f.status === "unreviewed" ? (
                  <>
                    {(f.check !== "passed" || f.reports > 0) && (
                      <button type="button" onClick={() => act(f.id, "allow")} className="brut-sm press flex-1 rounded-full bg-sports py-1 text-xs font-extrabold">
                        {f.reports > 0 && f.check === "passed" ? "✓ Keep" : "✓ Allow anyway"}
                      </button>
                    )}
                    <button type="button" onClick={() => act(f.id, "reject")} className="brut-sm press flex-1 rounded-full bg-casino py-1 text-xs font-extrabold">
                      ✗ Reject
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => act(f.id, "reset")} className="brut-sm press flex-1 rounded-full bg-paper py-1 text-xs font-extrabold">
                    ↶ Undo
                  </button>
                )}
              </div>
            </div>
          </motion.li>
        ))}
      </ul>
      {matches.length > shown.length && (
        <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="brut press mx-auto mt-6 block rounded-full bg-paper px-6 py-2 font-extrabold">
          Show more ({matches.length - shown.length} left)
        </button>
      )}
    </div>
  );
}
