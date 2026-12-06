"use client";

import Link from "next/link";
import { useState } from "react";
import { CountUp } from "@/components/motion/count-up";
import { GameHeader } from "@/components/games/game-header";
import { Toast, shareResult, useToast } from "@/components/games/toast";
import { MISSED, ROUND, maxScore, pointsFor, rankFor, summarize, tiersFor, tile } from "@/lib/guess/scoring";
import { MAX_GUESSES, challengeQuery, clockFor, describe, pacingFor, parseChoice, type AnswerMode } from "../logic";
import { clueUrl } from "../media";
import type { GuessSetup } from "../setups";
import { TierBadge } from "./badges";
import type { Result } from "./saved";

const plain = (name: string) => name.replace(/\s*\(.*\)$/, "");
const FRIEND_ANSWERS: [AnswerMode, string][] = [
  ["typed", "⌨ Type answers"],
  ["pick", "👆 Pick from 4"],
];

/** The results page after a round: score, stats, sharing, a challenge link and every clue with its answer. */
export function Results({
  setup,
  puzzle,
  result,
  streak,
  onMenu,
  onAgain,
  freeNote,
}: {
  setup: GuessSetup;
  puzzle: number;
  result: Result;
  streak: number;
  onMenu: () => void;
  onAgain?: () => void;
  /** Free play: how many free rounds are left today. */
  freeNote?: string;
}) {
  const { toast, show } = useToast();
  const sum = summarize(result.answers);
  // Titles are set for a round of ten; a 5 or 20 is scaled to match.
  const rank = rankFor(Math.round((sum.score * ROUND) / Math.max(1, result.clues.length)), setup.ranks);
  const choice = parseChoice(setup, new URLSearchParams(result.query));
  const picked = result.answer === "pick";
  const what =
    result.mode === "daily"
      ? `Daily #${puzzle}`
      : `${result.mode === "challenge" ? "Challenge" : "Free play"} · ${describe(setup, choice)}${picked ? " · pick from 4" : ""}`;
  /** How the friend answers a challenge: the host picks, starting from how they played. */
  const [friendAnswer, setFriendAnswer] = useState<AnswerMode>(result.answer ?? "typed");
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const sectionUrl = `${origin}/guess/${setup.slug}`;
  const challengeUrl = `${sectionUrl}?${challengeQuery(setup, choice, { ids: result.clues.map((c) => c.id), score: sum.score, answer: friendAnswer })}`;

  const share = async () => {
    const link = result.mode === "daily" ? sectionUrl : challengeUrl;
    const text = `${setup.name} · ${what}\n${sum.score} pts · ${sum.right}/${result.answers.length} · ${rank}\n${result.answers.map(tile).join("")}\n${link}`;
    const msg = await shareResult(text);
    if (msg) show(msg);
  };
  const challenge = async () => {
    const msg = await shareResult(`Can you beat ${sum.score} on my ${setup.name} round? ${challengeUrl}`);
    if (msg) show(msg === "Copied to clipboard" ? "Challenge link copied" : msg);
  };

  const ladder = !!setup.clue.ladder;
  /** Scored by step: a ladder's photo, or a stepped zoom's level. */
  const stepped = !!pacingFor(setup);
  const stepWord = ladder ? "photo" : "zoom";
  const clock = clockFor(setup);
  const right = result.answers.filter((a) => a.correct);
  const avgStep = right.length ? right.reduce((s, a) => s + (a.step ?? 1), 0) / right.length : null;
  const stats: [string, string][] = [
    ["Named", `${sum.right}/${result.answers.length}`],
    ...((stepped
      ? [
          [`Average ${stepWord}`, avgStep === null ? "—" : avgStep.toFixed(1)],
          [`On ${stepWord} 1`, `${right.filter((a) => a.step === 1).length}`],
        ]
      : [
          ["Average", sum.average === null ? "—" : `${sum.average.toFixed(1)}s`],
          ["Fastest", sum.fastest === null ? "—" : `${sum.fastest.toFixed(1)}s`],
        ]) as [string, string][]),
    ["Best run", `${sum.bestRun} in a row`],
  ];
  const beat = result.mode === "challenge" && typeof result.beat === "number" ? result.beat : null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-6 pb-10 sm:px-6">
      <GameHeader title={setup.name} backHref="/guess" backLabel="Topics" />
      <section className={`brut relative rounded-[28px] p-6 sm:p-8 ${setup.bg}`}>
        <Toast toast={toast} />
        <p className="font-mono text-xs font-bold">
          {what}
          {result.mode === "daily" && ` · 🔥 ${streak}-day ${setup.short.toLowerCase()} streak`}
        </p>
        <div className="mt-2 flex flex-wrap items-end gap-x-5 gap-y-1">
          <p className="wide text-5xl font-black uppercase sm:text-6xl">
            <CountUp value={sum.score} duration={1} /> <span className="text-2xl">/ {maxScore(result.clues.length)}</span>
          </p>
          <p className="pb-2 font-display text-xl">{rank}</p>
        </div>
        {beat !== null && (
          <p className="brut-sm mt-3 w-fit rounded-2xl bg-paper px-4 py-2 font-display text-lg">
            {sum.score > beat ? `You won! ${sum.score} beats ${beat}` : sum.score === beat ? `A tie at ${beat}` : `So close: they scored ${beat}`}
          </p>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stats.map(([k, v]) => (
            <div key={k} className="rounded-2xl border-2 border-ink bg-paper px-3 py-2">
              <dt className="font-mono text-[10px] font-bold uppercase">{k}</dt>
              <dd className="font-display text-lg">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-3 flex flex-wrap gap-1.5 rounded-2xl border-2 border-ink bg-paper p-2">
          {[...tiersFor(stepped, setup.clue.stepLabels), MISSED].map((t) => {
            const n = sum.counts.get(t.id) ?? 0;
            if (!n) return null;
            return (
              <span key={t.id} className="rounded-full border-2 border-ink px-2.5 py-0.5 font-display text-xs" style={{ background: t.color, color: t.ink }}>
                {t.icon} {t.label} ×{n}
              </span>
            );
          })}
          {sum.hints > 0 && (
            <span className="rounded-full border-2 border-dashed border-ink bg-paper px-2.5 py-0.5 font-display text-xs">
              💡 {sum.hints} hint{sum.hints === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={share} className="brut press rounded-full bg-pop px-6 py-2.5 font-extrabold text-paper">
            Share result
          </button>
          {result.mode !== "daily" && (
            <button type="button" onClick={challenge} className="brut press rounded-full bg-daily px-6 py-2.5 font-extrabold">
              ⚔ Challenge a friend
            </button>
          )}
          {onAgain && (
            <button type="button" onClick={onAgain} className="brut press rounded-full bg-ink px-6 py-2.5 font-extrabold text-paper">
              Play another {result.clues.length === ROUND ? "ten" : result.clues.length} →
            </button>
          )}
          {!onAgain && result.mode !== "daily" && (
            <Link href="/daily" className="brut press rounded-full bg-faces px-6 py-2.5 font-extrabold">
              Play today’s Daily →
            </Link>
          )}
          <button type="button" onClick={onMenu} className="brut press rounded-full bg-paper px-6 py-2.5 font-extrabold">
            {result.mode === "free" ? "Change the mix" : "Free play →"}
          </button>
        </div>
        {freeNote && (
          <p className="mt-3 font-mono text-xs font-bold">
            {freeNote}
            {!onAgain && " · more at midnight. The Daily and live rooms are always open."}
          </p>
        )}
        {result.mode !== "daily" && (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-bold">Your friend will:</span>
              {FRIEND_ANSWERS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={friendAnswer === id}
                  onClick={() => setFriendAnswer(id)}
                  className={`brut-sm press rounded-full px-3 py-1 text-xs font-extrabold ${friendAnswer === id ? "bg-ink text-paper" : "bg-paper"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 font-mono text-[11px] font-bold">The challenge link holds this exact set, so a friend plays the same {result.clues.length}.</p>
          </>
        )}
      </section>

      <section>
        <p className="font-display text-sm">One by one</p>
        <ol className="mt-2 grid gap-2 md:grid-cols-2">
          {result.clues.map((f, i) => {
            const a = result.answers[i];
            if (!a) return null;
            return (
              <li key={`${f.id}-${i}`} className="brut-sm flex items-center gap-3 rounded-2xl bg-paper p-2 pr-4">
                <span className="w-5 text-center font-mono text-xs font-bold">{i + 1}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={clueUrl(f.steps?.[(a.step ?? 1) - 1]?.image ?? f.image)}
                  alt={plain(f.name)}
                  className={`size-14 shrink-0 rounded-xl border-2 border-ink object-cover ${ladder ? "object-center" : "object-top"} ${a.correct ? "" : "grayscale"}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-extrabold">{plain(f.name)}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <TierBadge answer={a} />
                    <span className="font-mono text-[11px] font-bold">
                      {a.correct
                        ? a.step
                          ? `photo ${a.step}`
                          : `${a.seconds.toFixed(1)}s`
                        : a.seconds >= clock
                          ? "time ran out"
                          : picked && a.typed
                            ? `picked ${a.typed}`
                            : a.guesses >= MAX_GUESSES
                              ? `${MAX_GUESSES} wrong guesses`
                              : "skipped"}
                      {a.correct && a.guesses > 1 && !picked ? ` · guess ${a.guesses}` : ""}
                      {a.hint ? " · hint" : ""}
                    </span>
                  </div>
                  {a.typed && a.correct && !picked && (
                    <p className="truncate font-mono text-[10px] text-ink-soft">
                      You typed “{a.typed}”{a.forgiven ? " · typo forgiven" : ""}
                    </p>
                  )}
                </div>
                <span className="font-display text-xl">+{pointsFor(a)}</span>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
