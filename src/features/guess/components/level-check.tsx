"use client";

import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from "motion/react";
import { useEffect, useState } from "react";
import type { LevelCheckFace } from "@/app/api/levels-check/route";
import { LEVEL_LABEL, REACHES, REACH_LABEL, type PictureLevel, type Reach } from "@/lib/guess/levels";
import { CATEGORY_LABEL, type Category } from "../../whos-that/logic.ts";
import { clueUrl } from "../media.ts";

const LEVEL_BG: Record<PictureLevel, string> = { easy: "bg-sports", medium: "bg-daily", hard: "bg-casino" };
/** Faces skipped on this device: they keep their automatic level and stop coming up. */
const SKIPPED_KEY = "guess:levels-check:skipped";
/** How far a card must travel (px) to count as a swipe. */
const SWIPE = 90;

type Update = { id: string; level?: PictureLevel; reach?: Reach; undo?: boolean };

const readSkipped = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(SKIPPED_KEY) ?? "[]");
  } catch {
    return [];
  }
};
const writeSkipped = (ids: string[]) => {
  try {
    localStorage.setItem(SKIPPED_KEY, JSON.stringify(ids));
  } catch {}
};

/**
 * Hand-checking the levels of the Global Faces that start Easy or Medium,
 * one face at a time, best known first: swipe right for Easy, up for Medium,
 * left for Hard (or tap the buttons). Skip keeps the automatic level. Each
 * answer saves at once into levels.json, so it can be left and resumed.
 */
export function LevelCheck() {
  const [faces, setFaces] = useState<LevelCheckFace[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [history, setHistory] = useState<{ id: string; skip: boolean }[]>([]);
  const [reach, setReach] = useState<Reach | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/levels-check")
      .then((r) => r.json())
      .then((data: LevelCheckFace[]) => {
        setSkipped(readSkipped());
        setFaces(data);
      })
      .catch(() => setError("Couldn't load the faces. Is the dev server running on the laptop?"));
  }, []);

  if (error) return <p className="p-10 text-center font-bold">{error}</p>;
  if (!faces) return <p className="p-10 text-center font-mono">Loading faces…</p>;

  const queue = faces.filter((f) => !f.checked && !skipped.includes(f.id));
  const face = queue[0];
  const done = faces.filter((f) => f.checked).length;
  const easyLeft = queue.filter((f) => f.auto.level === "easy").length;

  const post = (updates: Update[]) =>
    fetch("/api/levels-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ updates }) }).then((r) => {
      if (!r.ok) throw new Error();
    });

  const answer = (level: PictureLevel) => {
    if (!face) return;
    const r = reach ?? face.reach;
    setFaces((fs) => fs && fs.map((f) => (f.id === face.id ? { ...f, level, reach: r, checked: true } : f)));
    setHistory((h) => [...h, { id: face.id, skip: false }]);
    setReach(null);
    post([{ id: face.id, level, reach: r }]).catch(() => setError("Saving failed. Is the dev server running on the laptop?"));
  };

  const skip = () => {
    if (!face) return;
    const next = [...skipped, face.id];
    setSkipped(next);
    writeSkipped(next);
    setHistory((h) => [...h, { id: face.id, skip: true }]);
    setReach(null);
  };

  const undo = () => {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setReach(null);
    if (last.skip) {
      const next = skipped.filter((id) => id !== last.id);
      setSkipped(next);
      writeSkipped(next);
      return;
    }
    setFaces((fs) => fs && fs.map((f) => (f.id === last.id ? { ...f, level: f.auto.level, reach: f.auto.reach, checked: false } : f)));
    post([{ id: last.id, undo: true }]).catch(() => setError("Saving failed. Is the dev server running on the laptop?"));
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-5rem)] max-w-md flex-col px-4 pt-4 pb-6">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="wide text-xl font-black uppercase">Check levels</h1>
        <p className="font-mono text-xs font-bold">
          {done} done · {queue.length} left
        </p>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full border-2 border-ink bg-paper">
        <div className="h-full bg-sports transition-all" style={{ width: `${faces.length ? (done / faces.length) * 100 : 0}%` }} />
      </div>
      <p className="mt-2 text-xs leading-snug text-ink-soft">
        Optional: levels come from Wikipedia page views. Fix any that look wrong. Could most people name them? <b>→ Easy</b> · <b>↑ Medium</b> ·{" "}
        <b>← Hard</b>. Not sure? Skip keeps the automatic level.
        {easyLeft > 0 ? ` The ${easyLeft} Easy ones come first: those matter most.` : ""}
      </p>

      <div className="relative mt-4 flex-1">
        <AnimatePresence>
          {face ? (
            <Card key={face.id} face={face} onAnswer={answer} />
          ) : (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pt-20 text-center font-mono text-sm">
              All done. 🎉
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {face && (
        <>
          <label className="mt-3 flex items-center gap-2 font-mono text-xs font-bold">
            Known
            <select
              value={reach ?? face.reach}
              onChange={(e) => setReach(e.target.value as Reach)}
              className="brut-sm min-w-0 flex-1 rounded-full bg-paper px-3 py-1 text-xs font-bold"
            >
              {REACHES.map((r) => (
                <option key={r} value={r}>
                  {r === "global" ? "worldwide (Global)" : `mostly in ${REACH_LABEL[r]}`}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button type="button" onClick={() => answer("hard")} className={`brut press rounded-full py-3 font-extrabold ${LEVEL_BG.hard}`}>
              ← {LEVEL_LABEL.hard}
            </button>
            <button type="button" onClick={() => answer("medium")} className={`brut press rounded-full py-3 font-extrabold ${LEVEL_BG.medium}`}>
              ↑ {LEVEL_LABEL.medium}
            </button>
            <button type="button" onClick={() => answer("easy")} className={`brut press rounded-full py-3 font-extrabold ${LEVEL_BG.easy}`}>
              {LEVEL_LABEL.easy} →
            </button>
          </div>
        </>
      )}
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={undo} disabled={!history.length} className="brut-sm press flex-1 rounded-full bg-paper py-2 text-sm font-extrabold disabled:opacity-40">
          ↶ Undo
        </button>
        {face && (
          <button type="button" onClick={skip} className="brut-sm press flex-1 rounded-full bg-paper py-2 text-sm font-extrabold">
            Skip
          </button>
        )}
      </div>
    </div>
  );
}

/** One face: drag it right, up or left to answer. It tints towards the level it would get. */
function Card({ face, onAnswer }: { face: LevelCheckFace; onAnswer: (level: PictureLevel) => void }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-12, 12]);
  const easy = useTransform(x, [0, SWIPE], [0, 1]);
  const hard = useTransform(x, [-SWIPE, 0], [1, 0]);
  const medium = useTransform(y, [-SWIPE, 0], [1, 0]);

  const end = (_: unknown, info: PanInfo) => {
    const { x: dx, y: dy } = info.offset;
    if (-dy > SWIPE && -dy > Math.abs(dx)) onAnswer("medium");
    else if (dx > SWIPE) onAnswer("easy");
    else if (dx < -SWIPE) onAnswer("hard");
  };

  return (
    <motion.div
      className="brut absolute inset-0 flex touch-none flex-col overflow-hidden rounded-3xl bg-paper select-none"
      style={{ x, y, rotate }}
      drag
      dragSnapToOrigin
      dragElastic={0.6}
      onDragEnd={end}
      initial={{ scale: 0.95, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
    >
      <div className="relative min-h-0 flex-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={clueUrl(face.image)} alt={face.name} draggable={false} className="absolute inset-0 size-full object-cover object-top" />
        <motion.span style={{ opacity: easy }} className="absolute top-4 left-4 rounded-full border-2 border-ink bg-sports px-3 py-1 font-extrabold">
          Easy
        </motion.span>
        <motion.span style={{ opacity: hard }} className="absolute top-4 right-4 rounded-full border-2 border-ink bg-casino px-3 py-1 font-extrabold">
          Hard
        </motion.span>
        <motion.span style={{ opacity: medium }} className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border-2 border-ink bg-daily px-3 py-1 font-extrabold">
          Medium
        </motion.span>
      </div>
      <div className="border-t-2 border-ink p-3">
        <p className="font-display text-lg leading-tight">{face.name}</p>
        <p className="mt-0.5 font-mono text-[11px] font-bold text-ink-soft">
          {CATEGORY_LABEL[face.category as Category] ?? face.category}
          {face.country ? ` · ${face.country.toUpperCase()}` : ""} · now {LEVEL_LABEL[face.auto.level]}
        </p>
      </div>
    </motion.div>
  );
}
