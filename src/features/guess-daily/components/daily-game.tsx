"use client";

import { motion } from "motion/react";
import { usePlaying } from "@/lib/use-playing";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { GameHeader } from "@/components/games/game-header";
import { useDailyPuzzle } from "@/lib/use-daily-puzzle";
import { useHydrated } from "@/lib/use-hydrated";
import { clueUrl } from "@/features/guess/media";
import { DAILY, clock, type DailyPicture, type Feedback } from "../logic";
import { NEW_SLOT, isOpen, liveStreak, loadStore, recordFinish, rightCount, saveStore, type Answer, type DayState, type SlotState, type Store } from "../store";
import { FocusCard } from "./focus-card";
import { Blanks, PictureFrame, TryTiles } from "./parts";

/** The Pixiq Daily: six pictures at once, a typed box under each, two minutes on the clock. */
export function DailyGame() {
  const hydrated = useHydrated();
  const day = useDailyPuzzle();
  if (!hydrated || day === null) return <div className="mx-auto mt-6 h-[520px] w-full max-w-5xl animate-pulse rounded-[32px] bg-paper-deep" />;
  return <Game key={day} day={day} />;
}

type Phase = "intro" | "loading" | "playing" | "finishing" | "done";

/** Wall-clock time: the Daily's clock survives a reload, so it can't use performance.now(). */
const wallClock = () => Date.now();

async function post<T>(body: object): Promise<T> {
  const res = await fetch("/api/daily", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Something went wrong");
  return res.json() as Promise<T>;
}

function Game({ day }: { day: number }) {
  const [store, setStore] = useState<Store>(loadStore);
  const storeRef = useRef(store);
  const update = (fn: (s: Store) => Store) => {
    const next = fn(storeRef.current);
    storeRef.current = next;
    setStore(next);
    saveStore(next);
  };
  const today = store.days[day];
  const [phase, setPhase] = useState<Phase>(() => (today?.finished ? "done" : today ? "playing" : "intro"));
  const [error, setError] = useState<string | null>(null);
  usePlaying(phase === "playing" || phase === "finishing");
  const [now, setNow] = useState(() => wallClock());
  const [confirmDone, setConfirmDone] = useState(false);

  const setDay = (fn: (d: DayState) => DayState) => update((s) => (s.days[day] ? { ...s, days: { ...s.days, [day]: fn(s.days[day]) } } : s));

  const start = async () => {
    setPhase("loading");
    setError(null);
    try {
      const { pictures } = await post<{ pictures: DailyPicture[] }>({ action: "pictures", day });
      if (!pictures.length) throw new Error("No pictures today yet");
      // Wait (briefly) for the photos, so the clock doesn't run on empty frames.
      await Promise.race([
        Promise.all(pictures.map((p) => new Promise((done) => Object.assign(new Image(), { onload: done, onerror: done, src: clueUrl(p.image) })))),
        new Promise((done) => window.setTimeout(done, 4000)),
      ]);
      const started = wallClock();
      setNow(started);
      update((s) => ({ ...s, days: { ...s.days, [day]: { pictures, started, slots: pictures.map(() => NEW_SLOT) } } }));
      setPhase("playing");
    } catch (e) {
      setError((e as Error).message);
      setPhase("intro");
    }
  };

  const finish = async () => {
    const d = storeRef.current.days[day];
    if (!d || d.finished || phase === "finishing") return;
    setPhase("finishing");
    const seconds = Math.min(DAILY.seconds, (wallClock() - d.started) / 1000);
    let answers: Answer[] = [];
    try {
      answers = (await post<{ answers: Answer[] }>({ action: "answers", day })).answers;
    } catch {
      // The answers can be fetched again from the results page.
    }
    update((s) => {
      const cur = s.days[day];
      if (!cur || cur.finished) return s;
      const done = { ...s, days: { ...s.days, [day]: { ...cur, finished: { seconds, answers } } } };
      return recordFinish(done, day, rightCount(cur));
    });
    setPhase("done");
  };

  // The clock: auto-submits at 0.
  const tick = useEffectEvent(() => {
    const t = wallClock();
    setNow(t);
    const d = storeRef.current.days[day];
    if (d && !d.finished && (t - d.started) / 1000 >= DAILY.seconds) finish();
  });
  useEffect(() => {
    if (phase !== "playing") return;
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [phase]);

  const onSlot = (slot: number, next: SlotState) => {
    setDay((d) => ({ ...d, slots: d.slots.map((s, i) => (i === slot ? next : s)) }));
    // Every box answered or out of tries: done.
    const d = storeRef.current.days[day];
    if (d && !d.slots.some(isOpen)) finish();
  };

  if (phase === "done" && today?.finished) {
    return (
      <FocusCard
        day={day}
        state={today}
        store={store}
        onAnswers={(answers) => setDay((d) => (d.finished ? { ...d, finished: { ...d.finished, answers } } : d))}
        fetchAnswers={() => post<{ answers: Answer[] }>({ action: "answers", day }).then((r) => r.answers)}
      />
    );
  }

  if (phase === "intro" || phase === "loading" || !today) {
    return <Intro day={day} streak={liveStreak(store.streak, day)} loading={phase === "loading"} error={error} onStart={start} />;
  }

  const left = Math.max(0, DAILY.seconds - (now - today.started) / 1000);
  const open = today.slots.filter(isOpen).length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pt-4 pb-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="wide text-xl leading-none font-black uppercase sm:text-2xl">Pixiq Daily</h1>
        <span className="brut-sm rounded-full bg-daily px-3 py-1 font-mono text-[11px] font-bold">#{day}</span>
        <span
          className={`brut-sm ml-auto rounded-full px-4 py-1 font-display text-xl tabular-nums ${left <= 15 ? "animate-pulse bg-casino text-paper" : "bg-paper"}`}
          aria-label={`${Math.ceil(left)} seconds left`}
        >
          {clock(Math.ceil(left))}
        </span>
        {confirmDone ? (
          <span className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-bold">{open} still open. Finish?</span>
            <button type="button" onClick={finish} className="brut-sm press rounded-full bg-pop px-3 py-1 text-xs font-extrabold text-paper">
              Finish
            </button>
            <button type="button" onClick={() => setConfirmDone(false)} className="brut-sm press rounded-full bg-paper px-3 py-1 text-xs font-extrabold">
              Keep going
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => (open ? setConfirmDone(true) : finish())}
            disabled={phase === "finishing"}
            className="brut-sm press rounded-full bg-ink px-4 py-1.5 text-sm font-extrabold text-paper"
          >
            Done
          </button>
        )}
      </div>
      {/* Time bar */}
      <div className="h-2.5 overflow-hidden rounded-full border-2 border-ink bg-paper">
        <div className="h-full bg-faces transition-[width] duration-300 ease-linear" style={{ width: `${(left / DAILY.seconds) * 100}%` }} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
        {today.pictures.map((p, i) => (
          <PictureCard key={p.slot} day={day} picture={p} state={today.slots[i] ?? NEW_SLOT} locked={phase !== "playing"} onChange={(s) => onSlot(i, s)} />
        ))}
      </div>
      <p className="text-center font-mono text-[11px] text-ink-soft">
        Full names, famous surnames and small typos count · {DAILY.tries} tries a picture · green letters are in the right place, yellow are in the name elsewhere
      </p>
    </div>
  );
}

function Intro({ day, streak, loading, error, onStart }: { day: number; streak: number; loading: boolean; error: string | null; onStart: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-6 pb-10 sm:px-6">
      <GameHeader title="Pixiq Daily" backHref="/" backLabel="Home" badge={`#${day}`} />
      <section className="brut relative overflow-hidden rounded-[28px] bg-faces p-6 sm:p-8">
        <p className="font-mono text-xs font-bold">One Daily for everyone · new pictures at midnight</p>
        <h2 className="wide mt-2 text-3xl leading-none font-black uppercase sm:text-5xl">Six pictures. Two minutes.</h2>
        <ul className="mt-5 grid gap-2 text-sm font-bold sm:grid-cols-2">
          {[
            ["▦", "All six at once: a face, a place, a dish, an animal, a thing, a brand"],
            ["✎", "Type each name. The blanks show how long it is"],
            ["◐", "3 tries each. Letters light up green or yellow"],
            ["⏱", "The clock stops at 2:00, or tap Done"],
          ].map(([icon, text]) => (
            <li key={text} className="flex items-start gap-3 rounded-2xl border-2 border-ink bg-paper px-3 py-2">
              <span className="font-display text-lg leading-none">{icon}</span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button type="button" onClick={onStart} disabled={loading} className="brut press rounded-full bg-ink px-8 py-3 font-display text-xl text-paper disabled:opacity-60">
            {loading ? "Loading…" : "Start"}
          </button>
          {streak > 0 && <span className="font-mono text-xs font-bold">🔥 {streak}-day streak</span>}
        </div>
        {error && <p className="mt-3 font-mono text-xs font-bold text-casino">{error}</p>}
      </section>
    </div>
  );
}

function PictureCard({ day, picture, state, locked, onChange }: { day: number; picture: DailyPicture; state: SlotState; locked: boolean; onChange: (s: SlotState) => void }) {
  const [typed, setTyped] = useState("");
  const [checking, setChecking] = useState(false);
  const [shake, setShake] = useState(0);
  const open = isOpen(state) && !locked;
  const missed = !state.solved && state.tries.length >= DAILY.tries;
  const last = state.feedback[state.feedback.length - 1];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = typed.trim();
    if (!text || !open || checking) return;
    setChecking(true);
    try {
      const r = await post<{ correct: true; name: string } | { correct: false; feedback: Feedback }>({ action: "guess", day, slot: picture.slot, typed: text });
      if (r.correct) onChange({ ...state, tries: [...state.tries, text], solved: r.name });
      else {
        onChange({ ...state, tries: [...state.tries, text], feedback: [...state.feedback, r.feedback], known: { ...state.known, ...r.feedback.known } });
        setShake((n) => n + 1);
      }
      setTyped("");
    } catch {
      // A network slip doesn't cost a try.
    } finally {
      setChecking(false);
    }
  };

  return (
    <motion.div
      animate={{ x: shake ? (shake % 2 ? [0, -10, 9, -6, 3, 0] : [0, 10, -9, 6, -3, 0]) : 0 }}
      transition={{ duration: 0.4 }}
      className={`brut-sm flex flex-col gap-2 rounded-[22px] p-2 transition-colors sm:p-2.5 ${state.solved ? "bg-sports" : missed ? "bg-paper-deep" : "bg-paper"}`}
    >
      <PictureFrame picture={picture} className={missed ? "opacity-60 grayscale" : ""} />
      <Blanks shape={picture.shape} known={state.known} name={state.solved} />
      {state.solved ? (
        <p className="truncate rounded-xl border-2 border-ink bg-paper px-2 py-1.5 text-center text-sm font-extrabold">✓ {state.solved}</p>
      ) : missed ? (
        <p className="rounded-xl border-2 border-dashed border-ink/50 px-2 py-1.5 text-center text-sm font-extrabold text-ink-soft">Out of tries</p>
      ) : (
        <form onSubmit={submit} className="flex gap-1.5">
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={!open}
            maxLength={80}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="words"
            spellCheck={false}
            enterKeyHint="go"
            aria-label={`Name the ${picture.label.toLowerCase()} in picture ${picture.slot + 1}`}
            placeholder="Name it…"
            className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-white px-2 py-1.5 text-sm font-bold outline-none focus:border-pop"
          />
          <button type="submit" disabled={!open || checking || !typed.trim()} aria-label="Check" className="press rounded-xl border-2 border-ink bg-ink px-2.5 text-sm font-black text-paper disabled:opacity-40">
            ↵
          </button>
        </form>
      )}
      <div className="flex min-h-5 flex-col items-center gap-1.5 sm:flex-row sm:justify-between">
        <span className="flex gap-1" aria-label={`${DAILY.tries - state.tries.length} tries left`}>
          {Array.from({ length: DAILY.tries }, (_, i) => {
            const used = i < state.tries.length;
            const good = state.solved && i === state.tries.length - 1;
            return <span key={i} className={`size-2.5 rounded-full border-2 border-ink ${good ? "bg-ink" : used ? "bg-casino" : "bg-transparent"}`} />;
          })}
        </span>
        {last && !state.solved && <TryTiles feedback={last} />}
      </div>
    </motion.div>
  );
}
