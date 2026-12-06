"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GameHeader } from "@/components/games/game-header";
import { Toast, type ToastState } from "@/components/games/toast";
import { ROUND_CHOICES } from "@/lib/guess/scoring";
import { browserTimeZone, withHome } from "@/lib/guess/levels";
import { choiceQuery, describe, levelsFor, optionsFor, parseChoice, type AnswerMode, type Challenge, type Choice } from "../logic";
import { MIN_CLUES } from "../room/logic";
import { FREE_ROUNDS_PER_DAY, roundsLeftLabel } from "../practice";
import { plural, type GuessSetup } from "../setups";
import { Chip, FilterRow, Fold } from "./chips";
import { ThemedPicker } from "./picker";
import { albumCount } from "../album";
import type { Saved } from "./saved";

type Counts = { pool: number; facets: Record<string, Record<string, number>> };

/** A topic's page: a challenge (if the link carried one), then one big Play button with everything else folded under "Make it yours". */
export function Menu({
  setup,
  puzzle,
  saved,
  loading,
  challenge,
  onChallenge,
  onFree,
  freeLeft,
  onRoom,
  setPrefs,
  answer,
  setAnswer,
  toast,
}: {
  setup: GuessSetup;
  puzzle: number;
  saved: Saved;
  loading: boolean;
  challenge: (Challenge & { query: string }) | null;
  onChallenge: () => void;
  onFree: () => void;
  /** Free-play rounds still open today (shared by every Guess section). */
  freeLeft: number;
  /** Hosts a live room with these filters. */
  onRoom: () => void;
  setPrefs: (query: string) => void;
  /** How free play is answered: typed, or picked from four names. */
  answer: AnswerMode;
  setAnswer: (answer: AnswerMode) => void;
  toast: ToastState;
}) {
  const choice = parseChoice(setup, new URLSearchParams(saved.prefs));
  const query = choiceQuery(setup, choice);
  const [counts, setCounts] = useState<{ query: string; data: Counts } | null>(null);
  useEffect(() => {
    let current = true;
    fetch(`/api/guess/options?section=${setup.slug}&${withHome(query, browserTimeZone())}`)
      .then((r) => r.json())
      .then((data: Counts) => {
        if (current) setCounts({ query, data });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [setup.slug, query]);
  const c = counts?.data;
  const fresh = counts?.query === query;

  const set = (next: Choice) => setPrefs(choiceQuery(setup, next));
  const toggle = (facet: string, value: string) => {
    const now = choice.facets[facet] ?? [];
    const values = now.includes(value) ? now.filter((v) => v !== value) : [...now, value];
    set({ ...choice, facets: { ...choice.facets, [facet]: values } });
  };
  const out = freeLeft === 0;
  const challengeChoice = challenge ? parseChoice(setup, new URLSearchParams(challenge.query)) : null;
  const pool = c?.pool ?? 0;
  const short = fresh && pool < choice.count;
  const levelLabel = levelsFor(setup).find((l) => l.id === choice.level)?.label ?? "Mix";
  const summary = `${answer === "pick" ? "Pick from 4" : "Typed"} · ${levelLabel} · ${choice.count} ${plural(setup)}`;

  const answers = (
    <FilterRow label="Answers" hint={answer === "pick" ? "tap one of four names · half points" : "type the name · small typos are fine"}>
      <Chip on={answer === "typed"} title="Type the answer; small typos are forgiven" onClick={() => setAnswer("typed")}>
        Type it
      </Chip>
      <Chip on={answer === "pick"} title="Pick the answer from four names, for half points" onClick={() => setAnswer("pick")}>
        Pick from 4
      </Chip>
    </FilterRow>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-6 pb-10 sm:px-6">
      <GameHeader title={setup.name} backHref="/guess" backLabel="Topics" />
      <div className="relative">
        <Toast toast={toast} />
      </div>

      {challenge && challengeChoice && (
        <section className="brut rounded-[28px] bg-daily p-6 sm:p-8">
          <p className="font-mono text-xs font-bold">
            Challenge · {challenge.ids.length} {plural(setup)} · {describe(setup, challengeChoice)} ·{" "}
            {challenge.answer === "pick" ? "pick from 4" : "type the answers"}
          </p>
          <h2 className="wide mt-2 text-3xl font-black uppercase sm:text-4xl">
            {challenge.score !== null ? `Beat ${challenge.score} points` : "You’ve been challenged"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed font-medium">
            A friend played this exact set and sent it to you. Same {plural(setup)}, same order.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={onChallenge}
            className="brut press mt-5 rounded-full bg-pop px-8 py-3 text-lg font-extrabold text-paper disabled:opacity-60"
          >
            {loading ? "Loading…" : "Take the challenge →"}
          </button>
        </section>
      )}

      <section aria-label="Play">
        <p className="font-mono text-xs font-bold">
          {roundsLeftLabel(freeLeft)}
          {saved.free.rounds > 0 && ` · your best ${saved.free.best}`}
          {albumCount(setup.slug) > 0 && ` · Album ${albumCount(setup.slug)}`}
        </p>
        {out && (
          <p className="mt-3 rounded-2xl border-2 border-dashed border-ink px-4 py-3 text-sm leading-relaxed font-medium">
            That’s your {FREE_ROUNDS_PER_DAY} free rounds for today. New ones arrive at midnight. You can still play{" "}
            <Link href="/daily" className="underline">
              the Daily
            </Link>
            , take a friend’s challenge or play with friends in a live room.
          </p>
        )}

        {setup.themes ? (
          <ThemedPicker
            setup={setup}
            day={puzzle}
            choice={choice}
            counts={c}
            fresh={fresh}
            loading={loading}
            locked={out}
            set={set}
            play={(next) => {
              if (next) set(next);
              onFree();
            }}
            extra={answers}
            summary={summary}
          />
        ) : (
          <>
            <button
              type="button"
              data-burst
              disabled={loading || out || !fresh || short}
              onClick={onFree}
              className="brut press mt-4 flex w-full flex-col items-center rounded-[24px] bg-pop px-6 py-5 text-paper disabled:opacity-60"
            >
              <span className="wide text-3xl font-black uppercase sm:text-4xl">▶ Play {choice.count}</span>
              <span className="mt-1 font-mono text-xs font-bold">
                {describe(setup, choice)}
                {fresh && !short && ` · ${pool} ${plural(setup)}`}
                {short && ` · not enough ${plural(setup)} in this mix yet`}
              </span>
            </button>
            <Fold label="Make it yours" summary={summary}>
              {answers}
              {setup.facets.map((f) => {
                const picked = choice.facets[f.id] ?? [];
                const n = c?.facets[f.id];
                return (
                  <FilterRow key={f.id} label={f.label} hint={picked.length > 1 ? "any of these" : "pick one or more"}>
                    <Chip on={!picked.length} onClick={() => set({ ...choice, facets: { ...choice.facets, [f.id]: [] } })}>
                      {f.anyLabel}
                    </Chip>
                    {f.top ? (
                      <BigFacet options={optionsFor(setup, f.id, n)} top={f.top} picked={picked} counts={n} label={f.label} onToggle={(v) => toggle(f.id, v)} />
                    ) : (
                      optionsFor(setup, f.id, n).map((o) => (
                        <Chip key={o.id} on={picked.includes(o.id)} n={n ? (n[o.id] ?? 0) : undefined} title={o.note} onClick={() => toggle(f.id, o.id)}>
                          {o.label}
                        </Chip>
                      ))
                    )}
                  </FilterRow>
                );
              })}
              <FilterRow label="Difficulty" hint="each picture is Easy, Medium or Hard">
                {levelsFor(setup).map((l) => (
                  <Chip key={l.id} on={choice.level === l.id} title={l.note} onClick={() => set({ ...choice, level: l.id })}>
                    {l.label}
                  </Chip>
                ))}
              </FilterRow>
              <FilterRow label="Round" hint={`${plural(setup)} per round`}>
                {ROUND_CHOICES.map((n) => (
                  <Chip key={n} on={choice.count === n} onClick={() => set({ ...choice, count: n })}>
                    {n}
                  </Chip>
                ))}
              </FilterRow>
            </Fold>
          </>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={loading || !fresh || pool < MIN_CLUES}
            onClick={onRoom}
            title="A live room: everyone on their own phone, same photos at the same moment"
            className="brut-sm press rounded-full bg-paper px-5 py-2.5 font-extrabold disabled:opacity-50"
          >
            Start a room with this mix
          </button>
          <Link href="/guess/room" className="font-mono text-xs font-bold underline">
            Have a room code?
          </Link>
        </div>
      </section>
    </div>
  );
}

/**
 * A facet with hundreds of values (teams, leagues, groups): the biggest few
 * as chips, anything already picked, and a search box for the rest.
 */
function BigFacet({
  options,
  top,
  picked,
  counts,
  label,
  onToggle,
}: {
  options: { id: string; label: string; note?: string }[];
  top: number;
  picked: string[];
  counts?: Record<string, number>;
  label: string;
  onToggle: (value: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const live = options.filter((o) => picked.includes(o.id) || !counts || (counts[o.id] ?? 0) > 0);
  const q = search.trim().toLowerCase();
  const shown = q
    ? live.filter((o) => o.label.toLowerCase().includes(q)).slice(0, 30)
    : [...live.filter((o) => picked.includes(o.id)), ...live.filter((o) => !picked.includes(o.id)).slice(0, Math.max(0, top - picked.length))];
  const rest = live.length - shown.length;
  return (
    <>
      {shown.map((o) => (
        <Chip key={o.id} on={picked.includes(o.id)} n={counts ? (counts[o.id] ?? 0) : undefined} title={o.note} onClick={() => onToggle(o.id)}>
          {o.label}
        </Chip>
      ))}
      {open ? (
        <input
          type="search"
          autoFocus
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Find a ${label.toLowerCase()}…`}
          aria-label={`Find a ${label.toLowerCase()}`}
          className="brut-sm min-w-0 rounded-full bg-paper px-3.5 py-1.5 text-sm font-bold"
        />
      ) : (
        rest > 0 && (
          <button type="button" onClick={() => setOpen(true)} className="rounded-full px-3 py-1.5 font-mono text-xs font-bold underline">
            + {rest} more · search
          </button>
        )
      )}
    </>
  );
}
