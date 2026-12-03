"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Toast, shareResult, useToast } from "@/components/games/toast";
import { GameHeader } from "@/components/games/game-header";
import { ResetCountdown } from "@/components/home/reset-countdown";
import { Modal } from "@/components/ui/modal";
import { DAILY, clock, ratingFor, shareText } from "../logic";
import { bestRating, liveStreak, outcomeOf, rightCount, type Answer, type DayState, type Store } from "../store";
import { Blanks, PictureFrame, TryTiles } from "./parts";

const OUTCOME_LABEL = { first: "First try", later: "Got there", miss: "Missed" } as const;
const OUTCOME_BG = { first: "bg-sports", later: "bg-daily", miss: "bg-miss text-paper" } as const;

/**
 * The results page: a camera focus rating instead of a score. Pictures named
 * stay sharp; missed ones stay blurred until tapped. Compares the player only
 * with their own record.
 */
export function FocusCard({
  day,
  state,
  store,
  onAnswers,
  fetchAnswers,
}: {
  day: number;
  state: DayState;
  store: Store;
  onAnswers: (a: Answer[]) => void;
  fetchAnswers: () => Promise<Answer[]>;
}) {
  const { toast, show } = useToast();
  const [open, setOpen] = useState<number | null>(null);
  const finished = state.finished!;
  const right = rightCount(state);
  const rating = ratingFor(right);
  const outcomes = state.slots.map(outcomeOf);
  const answers = finished.answers;

  // Answers that didn't arrive when the Daily ended: try again.
  const missing = answers.length < state.pictures.length;
  useEffect(() => {
    if (missing) fetchAnswers().then(onAnswers, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing]);

  const share = async () => {
    const link = `${window.location.origin}/daily`;
    const msg = await shareResult(shareText(day, outcomes, finished.seconds, link));
    if (msg) show(msg);
  };

  const streak = liveStreak(store.streak, day);
  const played = store.streak.played;
  const best = bestRating(store);
  const picture = open === null ? null : state.pictures[open];
  const answer = open === null ? null : answers.find((a) => a.slot === state.pictures[open].slot);
  const slot = open === null ? null : state.slots[open];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-6 pb-10 sm:px-6">
      <GameHeader title="Pixiq Daily" backHref="/guess" backLabel="Guess" badge={`#${day}`} />

      <section className="brut relative rounded-[28px] bg-ink p-5 text-paper sm:p-7">
        <Toast toast={toast} />
        {/* Viewfinder */}
        <div className="relative px-4 py-6 text-center sm:py-8">
          {["top-0 left-0 border-t-4 border-l-4", "top-0 right-0 border-t-4 border-r-4", "bottom-0 left-0 border-b-4 border-l-4", "right-0 bottom-0 border-r-4 border-b-4"].map((c) => (
            <span key={c} className={`absolute size-7 border-faces ${c}`} />
          ))}
          <p className="font-mono text-[11px] font-bold tracking-widest text-faces uppercase">Daily #{day} · focus check</p>
          <motion.h2
            className="wide mt-2 font-display text-4xl leading-none uppercase sm:text-6xl"
            initial={{ filter: "blur(14px)", opacity: 0.4, scale: 1.08 }}
            animate={{ filter: `blur(${Math.max(0, 4 - right) * 0.6}px)`, opacity: 1, scale: 1 }}
            transition={{ duration: 1.1, ease: "easeOut" }}
          >
            {rating.label}
          </motion.h2>
          <p className="mt-2 text-sm font-bold text-paper/80">{rating.line}</p>
          {/* Focus meter: one notch per picture named */}
          <div className="mx-auto mt-4 flex max-w-56 gap-1.5" aria-label={`${right} of ${DAILY.pictures}`}>
            {outcomes.map((o, i) => (
              <motion.span
                key={i}
                className={`h-2.5 flex-1 rounded-full border-2 border-paper ${o === "miss" ? "bg-transparent" : "bg-faces"}`}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ delay: 0.5 + i * 0.08 }}
              />
            ))}
          </div>
          <p className="mt-3 font-display text-2xl tabular-nums">
            {right}/{DAILY.pictures} · {clock(finished.seconds)}
          </p>
        </div>

        {/* The six, sharp or blurred */}
        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          {state.pictures.map((p, i) => {
            const o = outcomes[i];
            return (
              <button key={p.slot} type="button" onClick={() => setOpen(i)} className="press group relative rounded-[18px] text-left text-ink" aria-label={`See picture ${i + 1}`}>
                <PictureFrame picture={p} style={o === "miss" ? { filter: "blur(9px) grayscale(0.6)", transform: "scale(1.15)" } : undefined} />
                <span className={`absolute right-1.5 bottom-1.5 rounded-full border-2 border-ink px-1.5 font-mono text-[9px] font-black uppercase ${OUTCOME_BG[o]}`}>
                  {o === "miss" ? "?" : o === "first" ? "✓" : `✓${state.slots[i].tries.length}`}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-center font-mono text-[11px] text-paper/70">Tap a picture for its answer</p>

        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={share} className="brut-sm press rounded-full bg-faces px-6 py-2.5 font-display text-lg text-ink">
            Share
          </button>
        </div>
      </section>

      {/* You against you */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["Streak", streak ? `🔥 ${streak}` : "0"],
            ["Best streak", `${store.streak.maxStreak}`],
            ["Dailies played", `${played}`],
            ["Your sharpest", best ?? "—"],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="brut-sm rounded-2xl bg-paper px-3 py-2.5">
            <p className="font-mono text-[10px] font-bold text-ink-soft uppercase">{k}</p>
            <p className="font-display text-lg leading-tight">{v}</p>
          </div>
        ))}
      </section>
      <div className="flex justify-center">
        <ResetCountdown />
      </div>

      <Modal open={open !== null} onClose={() => setOpen(null)} title={answer?.name ?? (picture ? `Picture ${open! + 1}` : "")}>
        {picture && slot && (
          <div className="flex flex-col gap-3">
            <PictureFrame picture={picture} />
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-black uppercase ${OUTCOME_BG[outcomeOf(slot)]}`}>{OUTCOME_LABEL[outcomeOf(slot)]}</span>
              {answer?.tag && <span className="font-mono text-xs font-bold text-ink-soft">{answer.tag}</span>}
            </div>
            {answer ? <Blanks shape={picture.shape} known={{}} name={answer.name} /> : <p className="font-mono text-xs">Loading the answer…</p>}
            <div>
              <p className="font-mono text-[10px] font-bold text-ink-soft uppercase">Your tries</p>
              {slot.tries.length ? (
                <ol className="mt-1 flex flex-col gap-1.5">
                  {slot.tries.map((t, i) => {
                    const fb = slot.feedback[i];
                    return (
                      <li key={i} className="flex items-center justify-between gap-2 text-sm font-bold">
                        <span>
                          {i + 1}. {t}
                        </span>
                        {fb ? <TryTiles feedback={fb} /> : <span className="rounded-full border-2 border-ink bg-sports px-2 font-mono text-[10px] font-black">RIGHT</span>}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="mt-1 text-sm font-bold text-ink-soft">No tries</p>
              )}
            </div>
            {answer?.credit && (
              <p className="font-mono text-[10px] text-ink-soft">
                Photo:{" "}
                <a href={answer.credit.source} target="_blank" rel="noreferrer" className="underline">
                  {answer.credit.artist}
                </a>{" "}
                ·{" "}
                <a href={answer.credit.licenseUrl} target="_blank" rel="noreferrer" className="underline">
                  {answer.credit.license}
                </a>
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
