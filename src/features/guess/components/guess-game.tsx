"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useEffectEvent, useRef, useState } from "react";
import { burst } from "@/components/motion/burst";
import { CountUp } from "@/components/motion/count-up";
import { GameHeader } from "@/components/games/game-header";
import { Toast, useToast } from "@/components/games/toast";
import { advanceStreak } from "@/lib/daily";
import { bonusFor, onCombo, pointsFor, scoreOf, tierAt, tierAtStep, tierFor, tiersFor, type Answer } from "@/lib/guess/scoring";
import { browserTimeZone, withHome } from "@/lib/guess/levels";
import { writeJSON } from "@/lib/storage";
import { useDailyPuzzle } from "@/lib/use-daily-puzzle";
import { useHydrated } from "@/lib/use-hydrated";
import {
  MAX_GUESSES,
  choiceQuery,
  clockFor,
  describe,
  focusOrigin,
  pacingFor,
  parseChallenge,
  parseChoice,
  revealFrame,
  stepAt,
  type AnswerMode,
  type Challenge,
  type Hidden,
  type Revealed,
} from "../logic";
import { clueUrl } from "../media";
import { roomHref } from "../room/logic";
import { roundsLeft, roundsLeftLabel, spendRound } from "../practice";
import { SETUPS, type GuessSetup, type GuessSlug } from "../setups";
import { LiveTier, TierBadge } from "./badges";
import { KIND_LABEL, LadderStrip } from "./ladder";
import { Menu } from "./menu";
import { usePlaying } from "@/lib/use-playing";
import { feel, setSoundOn, soundOn } from "@/lib/feel";
import { collect } from "../album";
import { Results } from "./results";
import { TileCover } from "./tile-cover";
import { liveStreak, load, loadAnswerMode, loadPractice, saveAnswerMode, savePractice, storageKey, type Mode, type Result, type Saved } from "./saved";

/*
 * The play screen every Guess section shares. A round is a fixed list of
 * clues handed out by the server (daily, free play or a challenge link's
 * exact set), played one at a time against the clock; the section's setup
 * supplies the words, filters and colours.
 */

const post = async <T,>(url: string, body: unknown): Promise<T> => {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
};
type ClueRequest = { id: string; action: "guess" | "hint" | "reveal" | "report"; guess?: string; seconds?: number; hint?: boolean; missed?: boolean; step?: number; pick?: boolean };
/** How a clue went, sent with guesses and misses so the server can learn each photo's difficulty. `step`: a ladder's photo on screen. */
type PlayInfo = { seconds: number; hint: boolean; step?: number };
type GuessResult = { correct: boolean; forgiven: boolean; clue?: Revealed };

const plain = (name: string) => name.replace(/\s*\(.*\)$/, "");
const placeholder = ({ id, image }: Hidden): Revealed => ({ id, image, name: "…", tag: "", credit: { artist: "", license: "", licenseUrl: "", source: "" } });

/* ---------- Entry ---------- */

function Skeleton({ setup }: { setup: GuessSetup }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6">
      <GameHeader title={setup.name} backHref="/guess" backLabel="Topics" />
      <div className="mt-6 h-[420px] animate-pulse rounded-[32px] bg-paper-deep" />
    </div>
  );
}

export function GuessGame({ slug }: { slug: GuessSlug }) {
  const setup = SETUPS[slug];
  return (
    <Suspense fallback={<Skeleton setup={setup} />}>
      <Entry setup={setup} />
    </Suspense>
  );
}

function Entry({ setup }: { setup: GuessSetup }) {
  const hydrated = useHydrated();
  const puzzle = useDailyPuzzle();
  const params = useSearchParams();
  if (!hydrated || puzzle === null) return <Skeleton setup={setup} />;
  // A new link (say from Football to Tennis, or a challenge) starts over at the menu.
  return <Game key={params.toString()} setup={setup} puzzle={puzzle} params={params} />;
}

type Phase = "menu" | "loading" | "playing" | "reveal" | "done";

function Game({ setup, puzzle, params }: { setup: GuessSetup; puzzle: number; params: URLSearchParams }) {
  const slug = setup.slug;
  /** Seconds per clue: 15, or a ladder's steps × seconds per photo. */
  const SECONDS = clockFor(setup);
  const ladder = setup.clue.ladder;
  /** A section scored by step (a ladder's photo, a stepped zoom's level) rather than by seconds. */
  const pace = pacingFor(setup);
  const zooming = setup.clue.reveal === "zoom";
  const { toast, show } = useToast();
  const router = useRouter();
  const [saved, setSaved] = useState<Saved>(() => {
    const s = load(slug);
    // Filters in the link become the free-play choice.
    if (setup.facets.some((f) => params.has(f.id)) || params.has("level")) s.prefs = choiceQuery(setup, parseChoice(setup, params));
    return s;
  });
  const [challenge] = useState<(Challenge & { query: string }) | null>(() => {
    const ch = parseChallenge(params);
    return ch ? { ...ch, query: choiceQuery(setup, parseChoice(setup, params)) } : null;
  });
  /** How the player likes to answer free play (remembered for every section). */
  const [answerPref, setAnswerPref] = useState<AnswerMode>(loadAnswerMode);
  /** How this round is answered: the Daily is always typed, a challenge as its host picked. */
  const [answerMode, setAnswerMode] = useState<AnswerMode>("typed");
  const picking = answerMode === "pick";
  /** In a pick round, the name tapped for this clue. */
  const [picked, setPicked] = useState<string | null>(null);
  /** Free-play rounds started today, shared by every Guess section. */
  const [practice, setPractice] = useState(loadPractice);
  const freeLeft = roundsLeft(practice, puzzle);
  const savedRef = useRef(saved);
  const persist = (next: Saved) => {
    savedRef.current = next;
    setSaved(next);
    writeJSON(storageKey(slug), next);
  };
  const update = (fn: (s: Saved) => Saved) => persist(fn(savedRef.current));

  const [phase, setPhase] = useState<Phase>("menu");
  const [mode, setMode] = useState<Mode>("daily");
  /** The round's filters as a link query: the niche its plays count towards. */
  const [roundQuery, setRoundQuery] = useState("");
  const [clues, setClues] = useState<Hidden[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [revealedClues, setRevealed] = useState<(Revealed | null)[]>([]);
  const [index, setIndex] = useState(0);
  const [guess, setGuess] = useState("");
  const [guesses, setGuesses] = useState(0);
  /** `free`: given by the section's rules (Easy's continent with the last photo), so it costs nothing. */
  const [hint, setHint] = useState<{ label: string; initials: string; free?: boolean } | null>(null);
  /** A ladder photo the player tapped to look at again; null follows the newest. */
  const [viewing, setViewing] = useState<{ at: number; i: number } | null>(null);
  const [checking, setChecking] = useState(false);
  const [shake, setShake] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [confirmExit, setConfirmExit] = useState(false);
  const [sound, setSound] = useState(soundOn);
  const [result, setResult] = useState<Result | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Bumped whenever a clue ends, so a slow answer check for an old clue is ignored. */
  const turn = useRef(0);
  usePlaying(phase === "playing" || phase === "reveal");

  const clueApi = <T,>(body: ClueRequest, query = roundQuery) => post<T>("/api/guess/clue", { section: slug, query, ...(picking ? { pick: true } : {}), ...body });

  const clue = clues[index];
  const elapsed = phase === "playing" ? (now - startedAt) / 1000 : 0;
  const left = Math.max(0, SECONDS - elapsed);
  /** For a ladder: the photo on screen now (1 = the first), limited to the photos this clue has. */
  const steps = clue?.steps ?? [];
  const step = ladder ? Math.min(steps.length || 1, stepAt(ladder, elapsed)) : pace ? stepAt(pace, elapsed) : 0;
  /** The last step this clue has: a ladder's photos, or a stepped zoom's levels. */
  const lastStep = ladder ? steps.length : (pace?.steps ?? 0);
  /** A hint that halves the points: one the player asked for. */
  const paidHint = !!hint && !hint.free;

  /* ----- Starting and resuming ----- */

  const beginClue = (i: number, m: Mode) => {
    turn.current++;
    setIndex(i);
    setGuess("");
    setGuesses(0);
    setPicked(null);
    setHint(null);
    setViewing(null);
    setChecking(false);
    setConfirmExit(false);
    const t = performance.now();
    setStartedAt(t);
    setNow(t);
    setPhase("playing");
    if (m === "daily") update((s) => (s.live ? { ...s, live: { ...s.live, started: i } } : s));
    window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 60);
  };

  /** Fills in a clue's answer after it ends, for the reveal and the results page. `missed` records it as a miss. */
  const fetchReveal = (i: number, id: string, m: Mode, query: string, missed?: PlayInfo) => {
    clueApi<{ clue: Revealed }>({ id, action: "reveal", ...(missed ? { missed: true, ...missed } : {}) }, query)
      .then(({ clue: r }) => {
        setRevealed((prev) => Object.assign([...prev], { [i]: r }));
        // If the round already ended, fill the name into the results too.
        const patch = (res: Result) => (res.clues[i]?.id === r.id && res.clues[i].name === "…" ? { ...res, clues: Object.assign([...res.clues], { [i]: r }) } : res);
        setResult((prev) => prev && patch(prev));
        if (m === "daily") {
          update((s) => ({
            ...s,
            live: s.live ? { ...s.live, revealed: Object.assign([...s.live.revealed], { [i]: r }) } : s.live,
            daily: s.daily[puzzle] ? { ...s.daily, [puzzle]: patch(s.daily[puzzle]) } : s.daily,
          }));
        }
      })
      .catch(() => {});
  };

  const finish = (m: Mode, cs: Hidden[], ans: Answer[], rev: (Revealed | null)[], query: string) => {
    const r: Result = {
      mode: m,
      query,
      answers: ans,
      // A name that hasn't come back yet is filled in when it does.
      clues: cs.map((c, i) => rev[i] ?? placeholder(c)),
      beat: m === "challenge" ? (challenge?.score ?? null) : undefined,
      ...(m !== "daily" && picking ? { answer: "pick" as const } : {}),
    };
    const score = scoreOf(ans);
    collect(slug, ans.flatMap((a, i) => (a.correct && rev[i] ? [plain(rev[i].name)] : [])));
    const seen = (s: Saved) => [...s.seen, ...cs.map((c) => c.id)].slice(-150);
    if (m === "daily") {
      update((s) => ({ ...s, live: null, daily: { ...s.daily, [puzzle]: r }, streak: advanceStreak(s.streak, puzzle, true), seen: seen(s) }));
    } else {
      update((s) => ({ ...s, free: { rounds: s.free.rounds + 1, best: Math.max(s.free.best, score) }, seen: seen(s) }));
    }
    setResult(r);
    setPhase("done");
    window.scrollTo({ top: 0 });
    if (ans.filter((a) => a.correct).length >= 8) burst({ x: window.innerWidth / 2, y: window.innerHeight / 3, count: 70 });
  };

  const startRound = (m: Mode, cs: Hidden[], query: string, answer: AnswerMode = "typed") => {
    setMode(m);
    // A pick round needs every clue's names; without them it falls back to typing.
    setAnswerMode(answer === "pick" && cs.every((c) => (c.options?.length ?? 0) >= 2) ? "pick" : "typed");
    setRoundQuery(query);
    setClues(cs);
    setAnswers([]);
    setRevealed([]);
    window.scrollTo({ top: 0 });
    beginClue(0, m);
  };

  const startFree = async () => {
    // Another tab or section may have used rounds since this page loaded.
    const today = loadPractice();
    setPractice(today);
    if (roundsLeft(today, puzzle) === 0) {
      setResult(null);
      setPhase("menu");
      show("That’s your free rounds for today. More at midnight!", 3000);
      return;
    }
    const query = savedRef.current.prefs;
    setPhase("loading");
    try {
      const data = await post<{ clues: Hidden[] }>("/api/guess/round", {
        section: slug,
        mode: "free",
        query: withHome(query, browserTimeZone()),
        seen: savedRef.current.seen,
        answer: answerPref,
      });
      if (data.clues.length < 3) throw new Error("Not enough photos for these filters");
      // A round counts once it starts, so quitting halfway still uses it.
      const spent = spendRound(loadPractice(), puzzle);
      savePractice(spent);
      setPractice(spent);
      startRound("free", data.clues, query, answerPref);
    } catch (e) {
      show((e as Error).message, 2500);
      setPhase("menu");
    }
  };

  const startChallenge = async () => {
    if (!challenge) return;
    setPhase("loading");
    try {
      const query = `${challenge.query}${challenge.query ? "&" : ""}vs=${challenge.ids.join(".")}${challenge.answer === "pick" ? "&ans=pick" : ""}`;
      const data = await post<{ clues: Hidden[] }>("/api/guess/round", { section: slug, mode: "challenge", query });
      if (data.clues.length < 3) throw new Error("Those photos aren’t in play any more");
      startRound("challenge", data.clues, challenge.query, challenge.answer);
    } catch (e) {
      show((e as Error).message, 2500);
      setPhase("menu");
    }
  };

  /** Hosts a live room with the free-play filters, then goes to its lobby. */
  const startRoom = async () => {
    setPhase("loading");
    try {
      const { code } = await post<{ code: string }>("/api/guess/room", { section: slug, query: withHome(savedRef.current.prefs, browserTimeZone()) });
      router.push(roomHref(code));
    } catch (e) {
      show((e as Error).message, 3000);
      setPhase("menu");
    }
  };

  /* ----- Playing a clue ----- */

  const finishClue = (correct: boolean, opts: { typed?: string; forgiven?: boolean; used?: number; clue?: Revealed } = {}) => {
    if (phase !== "playing" || !clue) return;
    turn.current++;
    // Solo rounds: combos and the Final multiply points (the Daily Ten and live rooms don't).
    const bonus = mode === "daily" ? 1 : bonusFor(answers, index, clues.length);
    const a: Answer = {
      correct,
      seconds: Math.min(SECONDS, elapsed),
      hint: paidHint,
      guesses: opts.used ?? guesses + (correct ? 1 : 0),
      typed: opts.typed,
      forgiven: opts.forgiven,
      ...(picking ? { picked: true as const } : {}),
      ...(pace ? { step } : {}),
      ...(bonus > 1 ? { bonus } : {}),
    };
    feel(correct ? "right" : "wrong", bonus);
    const nextAnswers = [...answers, a];
    setAnswers(nextAnswers);
    if (opts.clue) setRevealed((prev) => Object.assign([...prev], { [index]: opts.clue }));
    else fetchReveal(index, clue.id, mode, roundQuery, { seconds: Math.min(SECONDS, elapsed), hint: paidHint, ...(pace ? { step } : {}) });
    if (mode === "daily") {
      const got = opts.clue;
      update((s) =>
        s.live
          ? { ...s, live: { ...s.live, answers: nextAnswers, revealed: got ? Object.assign([...s.live.revealed], { [index]: got }) : s.live.revealed } }
          : s,
      );
    }
    setPhase("reveal");
    if (correct) {
      const rect = inputRef.current?.getBoundingClientRect();
      burst({ x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2, y: rect ? rect.top : window.innerHeight / 2, count: 22 });
    }
  };


  const submit = async () => {
    const value = guess.trim();
    if (phase !== "playing" || !clue || !value || checking) return;
    const myTurn = turn.current;
    setChecking(true);
    try {
      const r = await clueApi<GuessResult>({ id: clue.id, action: "guess", guess: value, seconds: Math.min(SECONDS, elapsed), hint: paidHint, ...(pace ? { step } : {}) });
      if (turn.current !== myTurn) return; // the clock ran out meanwhile
      if (r.correct) return finishClue(true, { typed: value, forgiven: r.forgiven, clue: r.clue });
      const g = guesses + 1;
      setGuesses(g);
      setShake((s) => s + 1);
      setGuess("");
      if (g >= MAX_GUESSES) finishClue(false, { used: g });
      else show(`${setup.library === "people" ? "Not them" : "Not it"} · ${MAX_GUESSES - g} guess${MAX_GUESSES - g === 1 ? "" : "es"} left`, 1100);
    } catch {
      show("Couldn’t check that, try again", 1500);
    } finally {
      if (turn.current === myTurn) setChecking(false);
      inputRef.current?.focus({ preventScroll: true });
    }
  };

  /** A pick round: one tap. The wrong name ends the clue as a miss. */
  const pick = async (name: string) => {
    if (phase !== "playing" || !clue || checking) return;
    const myTurn = turn.current;
    setChecking(true);
    setPicked(name);
    try {
      const r = await clueApi<GuessResult>({ id: clue.id, action: "guess", guess: name, seconds: Math.min(SECONDS, elapsed), hint: false, ...(pace ? { step } : {}) });
      if (turn.current !== myTurn) return; // the clock ran out meanwhile
      if (r.correct) return finishClue(true, { typed: name, clue: r.clue });
      setShake((s) => s + 1);
      finishClue(false, { used: 1, typed: name });
    } catch {
      setPicked(null);
      show("Couldn’t check that, try again", 1500);
    } finally {
      if (turn.current === myTurn) setChecking(false);
    }
  };

  const askHint = async (free = false) => {
    if (!clue || hint) return;
    setHint({ label: "…", initials: "", free });
    try {
      setHint({ ...(await clueApi<{ label: string; initials: string }>({ id: clue.id, action: "hint" })), free });
    } catch {
      setHint(null);
    }
    if (!free) inputRef.current?.focus({ preventScroll: true });
  };

  /** A ladder or stepped zoom: go to the next photo or zoom level now instead of waiting (the clock jumps to it, so the points drop as if you'd waited). */
  const nextPhoto = () => {
    if (!pace || phase !== "playing" || step >= lastStep) return;
    const t = performance.now();
    setStartedAt(t - step * pace.stepSeconds * 1000);
    setNow(t);
    setViewing(null);
    inputRef.current?.focus({ preventScroll: true });
  };

  // Easy levels of a ladder section: the tag (the continent) appears by itself with the last photo.
  const level = mode === "daily" ? "mix" : parseChoice(setup, new URLSearchParams(roundQuery)).level;
  const freeHintLevel = !!ladder && !!setup.clue.hint?.freeAtLastPhoto.includes(level);

  // Clock: ticks while a clue is on screen; time running out counts as a miss.
  const tick = useEffectEvent(() => {
    const t = performance.now();
    setNow(t);
    const secs = (t - startedAt) / 1000;
    if (secs >= SECONDS) return finishClue(false);
    // Easy: the continent joins the last photo, free.
    if (freeHintLevel && ladder && !hint && steps.length && stepAt(ladder, secs) >= steps.length) askHint(true);
  });
  useEffect(() => {
    if (phase !== "playing") return;
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [phase, index]);

  const next = () => {
    if (phase !== "reveal") return;
    if (index + 1 < clues.length) return beginClue(index + 1, mode);
    finish(mode, clues, answers, revealedClues, roundQuery);
  };

  /** Leave mid-round. Daily: the clue on screen counts as missed and the rest wait for later. */
  const exit = () => {
    if (mode === "daily" && phase === "playing" && clue) {
      const missed: Answer = { correct: false, seconds: Math.min(SECONDS, elapsed), hint: paidHint, guesses, ...(pace ? { step } : {}) };
      const ans = [...answers, missed];
      update((s) => (s.live ? { ...s, live: { ...s.live, answers: ans } } : s));
      fetchReveal(index, clue.id, "daily", "", { seconds: Math.min(SECONDS, elapsed), hint: paidHint, ...(pace ? { step } : {}) });
    }
    turn.current++;
    setPhase("menu");
    setConfirmExit(false);
  };

  // Auto-advance after a reveal; Enter skips the wait.
  const auto = useEffectEvent(() => next());
  useEffect(() => {
    if (phase !== "reveal") return;
    const t = window.setTimeout(auto, 3800);
    return () => window.clearTimeout(t);
  }, [phase, index]);
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (phase === "reveal" && e.key === "Enter" && !e.repeat) {
      e.preventDefault();
      next();
    }
    // A pick round: keys 1 to 4 pick the names in order.
    const n = Number(e.key);
    if (phase === "playing" && picking && clue?.options && n >= 1 && n <= clue.options.length && !e.repeat && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      pick(clue.options[n - 1]);
    }
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // Preload the coming photos (this ladder's next ones, and the next clue) so they appear instantly.
  useEffect(() => {
    const n = clues[index + 1];
    for (const key of [...(clues[index]?.steps ?? []), ...(n ? (n.steps ?? [n.image]) : [])]) new Image().src = clueUrl(key);
  }, [clues, index]);

  /* ----- Screens ----- */

  if (phase === "done" && result) {
    return (
      <Results
        setup={setup}
        puzzle={puzzle}
        result={result}
        streak={liveStreak(saved.streak, puzzle)}
        onMenu={() => {
          setResult(null);
          setPhase("menu");
        }}
        onAgain={result.mode === "free" && freeLeft > 0 ? startFree : undefined}
        freeNote={result.mode === "free" ? roundsLeftLabel(freeLeft) : undefined}
      />
    );
  }

  if (phase === "menu" || phase === "loading") {
    return (
      <Menu
        setup={setup}
        puzzle={puzzle}
        saved={saved}
        loading={phase === "loading"}
        challenge={challenge}
        onChallenge={startChallenge}
        onFree={startFree}
        freeLeft={freeLeft}
        onRoom={startRoom}
        answer={answerPref}
        setAnswer={(a) => {
          setAnswerPref(a);
          saveAnswerMode(a);
        }}
        setPrefs={(prefs) => update((s) => ({ ...s, prefs }))}
        toast={toast}
      />
    );
  }

  if (!clue) return null;

  const reveal = phase === "reveal";
  const lastAnswer = answers[index];
  const shown = revealedClues[index];
  const score = scoreOf(answers);
  const { blur, zoom, visible } = reveal ? { blur: 0, zoom: 1, visible: true } : revealFrame(setup.clue.reveal, elapsed, SECONDS, setup.clue.zoom);
  const noun = setup.clue.noun;
  // What this picture plays for: the Final and combos (solo rounds only).
  const isFinal = mode !== "daily" && clues.length > 1 && index === clues.length - 1;
  const combo = mode !== "daily" && onCombo(answers.slice(0, index));
  const bonusLabel = isFinal && combo ? "Final + combo ×3" : isFinal ? "Final ×2" : combo ? "Combo ×2" : null;
  // A ladder shows one of its photos large: the newest, or one tapped in the strip below.
  const endedOn = Math.max(0, (lastAnswer?.step ?? 1) - 1);
  const viewIdx = !ladder ? 0 : viewing && viewing.at === (reveal ? -1 : step) ? viewing.i : reveal ? endedOn : step - 1;
  const ladderPhotos = reveal && shown?.steps?.length ? shown.steps : null;
  const image = ladder ? (ladderPhotos?.[viewIdx]?.image ?? steps[viewIdx] ?? clue.image) : clue.image;
  const credited = ladderPhotos?.[viewIdx] ?? shown;
  const tier = pace ? tierAtStep(step, setup.clue.stepLabels) : tierAt(elapsed);
  const badge =
    mode === "daily"
      ? `Daily #${puzzle}`
      : `${mode === "challenge" ? "Challenge" : "Free play"} · ${describe(setup, parseChoice(setup, new URLSearchParams(roundQuery)))}${picking ? " · pick from 4" : ""}`;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-3 pt-3 pb-8 sm:gap-4 sm:px-6 sm:pt-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="wide text-xl leading-none font-black uppercase sm:text-2xl">
          <span className="sm:hidden">{setup.short}</span>
          <span className="hidden sm:inline">{setup.name}</span>
        </h1>
        <span className="font-mono text-xs font-bold sm:hidden">
          {index + 1} / {clues.length}
        </span>
        <span className={`brut-sm hidden rounded-full px-3 py-1 font-mono text-[11px] font-bold sm:inline ${setup.bg}`}>{badge}</span>
        <AnimatePresence>
          {bonusLabel && (
            <motion.span
              key={bonusLabel}
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              className="rounded-full border-2 border-ink bg-daily px-2.5 py-0.5 font-display text-xs"
            >
              {bonusLabel}
            </motion.span>
          )}
        </AnimatePresence>
        <span className="relative ml-auto font-display text-xl">
          <CountUp value={score} duration={0.5} />
          <AnimatePresence>
            {reveal && lastAnswer?.correct && (
              <motion.span
                key={index}
                className="absolute top-0 right-full mr-2 rounded-full border-2 border-ink px-2 font-display text-sm whitespace-nowrap"
                style={{ background: tierFor(lastAnswer).color, color: tierFor(lastAnswer).ink }}
                initial={{ x: 16, scale: 0.6, opacity: 0 }}
                animate={{ x: 0, scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5 }}
              >
                +{pointsFor(lastAnswer)}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <button
          type="button"
          aria-pressed={sound}
          onClick={() => {
            setSound(!sound);
            setSoundOn(!sound);
          }}
          className="brut-sm press rounded-full bg-paper px-3 py-1 text-xs font-extrabold"
        >
          {sound ? "Sound on" : "Sound off"}
        </button>
        {confirmExit ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold">
              {mode === "daily" ? `This ${noun} counts as missed; the rest wait for you.` : "This round won’t be saved."}
            </span>
            <button type="button" onClick={exit} className="brut-sm press rounded-full bg-pop px-3 py-1 text-xs font-extrabold text-paper">
              Leave
            </button>
            <button type="button" onClick={() => setConfirmExit(false)} className="brut-sm press rounded-full bg-paper px-3 py-1 text-xs font-extrabold">
              Stay
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmExit(true)} className="brut-sm press rounded-full bg-paper px-3 py-1 text-xs font-extrabold">
            ✕ Exit
          </button>
        )}
      </div>

      {/* Progress pips */}
      <div className="flex gap-1.5" aria-label={`${noun} ${index + 1} of ${clues.length}`}>
        {clues.map((c, i) => {
          const a = answers[i];
          const color = a ? tierFor(a).color : i === index ? "#f3ede2" : "transparent";
          return (
            <span
              key={c.id}
              title={a ? `${tierFor(a).label} +${pointsFor(a)}` : undefined}
              className={`h-2.5 flex-1 rounded-full border-2 border-ink ${i === index && !a ? "animate-pulse" : ""}`}
              style={{ background: color }}
            />
          );
        })}
      </div>

      <div className="grid items-start gap-3 sm:gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Photo */}
        <div className="relative mx-auto w-full max-w-[min(100%,calc(100dvh-230px))]">
          <motion.div
            key={clue.id}
            className="brut relative aspect-square overflow-hidden rounded-[20px] bg-ink sm:rounded-[28px]"
            initial={{ rotateY: 80, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1, x: shake % 2 ? [0, -12, 10, -6, 0] : [0, 12, -10, 6, 0] }}
            transition={{ rotateY: { type: "spring", stiffness: 160, damping: 18 }, x: { duration: 0.35 } }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={clueUrl(image)}
              alt={`Mystery ${noun}`}
              draggable={false}
              className={`size-full select-none ${clue.tiles ? "bg-white object-contain p-[12%]" : `object-cover ${ladder || zooming ? "object-center" : "object-top"}`}`}
              style={{
                filter: `blur(${blur}px)`,
                transform: `scale(${clue.tiles ? 1 : zoom})`,
                opacity: visible ? 1 : 0,
                transformOrigin: zooming ? focusOrigin(clue.focus) : "50% 28%",
                transition: reveal ? "filter 0.4s, transform 0.5s" : "filter 0.12s linear, transform 0.12s linear",
              }}
            />
            {clue.tiles && <TileCover id={clue.id} step={reveal ? Infinity : step} steps={pace?.steps ?? 4} />}
            {!reveal && (
              <svg viewBox="0 0 40 40" className="absolute top-3 right-3 size-16">
                <circle cx="20" cy="20" r="17" fill="rgba(20,20,20,0.7)" />
                <circle
                  cx="20"
                  cy="20"
                  r="15"
                  fill="none"
                  stroke={left < 4 ? "#ff5a3c" : "#a78bfa"}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={`${(left / SECONDS) * 94.2} 94.2`}
                  transform="rotate(-90 20 20)"
                />
                <text x="20" y="21" textAnchor="middle" dominantBaseline="middle" fill="#f3ede2" fontSize="12" fontWeight="800" fontFamily="var(--font-bungee)">
                  {Math.ceil(left)}
                </text>
              </svg>
            )}
            {hint && !reveal && (
              <motion.span
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="absolute top-3 left-3 rounded-full border-2 border-ink bg-daily px-3 py-1 font-display text-xs"
              >
                {hint.free ? hint.label : `${hint.label} · ${hint.initials}`}
              </motion.span>
            )}
            <AnimatePresence>
              {reveal && shown && (
                <motion.div
                  className="absolute inset-x-0 bottom-0 p-4 text-paper"
                  style={{ background: "linear-gradient(transparent, rgba(20,20,20,0.92))" }}
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                >
                  <p className="font-display text-2xl leading-tight sm:text-3xl">{plain(shown.name)}</p>
                  <p className="font-mono text-[11px] font-bold opacity-80">{shown.tag}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
          {ladder && (
            <LadderStrip
              images={ladderPhotos ? ladderPhotos.map((p) => p.image) : steps}
              slots={Math.max(steps.length, ladderPhotos?.length ?? 0)}
              step={step}
              viewing={viewIdx}
              onView={(i) => setViewing({ at: reveal ? -1 : step, i })}
              secondsToNext={step < steps.length ? step * ladder.stepSeconds - elapsed : null}
              revealed={ladderPhotos ?? undefined}
            />
          )}
          {reveal && shown && credited && (
            <p className="mt-2 font-mono text-[10px] text-ink-soft">
              {ladderPhotos && "kind" in credited ? `${KIND_LABEL[credited.kind] ?? "Photo"} photo` : "Photo"}:{" "}
              <a href={credited.credit.source} target="_blank" rel="noreferrer" className="underline">
                {credited.credit.artist}
              </a>{" "}
              ·{" "}
              {credited.credit.licenseUrl ? (
                <a href={credited.credit.licenseUrl} target="_blank" rel="noreferrer" className="underline">
                  {credited.credit.license}
                </a>
              ) : (
                credited.credit.license
              )}{" "}
              · via Wikimedia Commons · <ReportPhoto id={credited.id} onReport={(id) => clueApi({ id, action: "report" }).catch(() => {})} />
              {ladderPhotos && " · tap a photo for its credit"}
            </p>
          )}
        </div>

        {/* Answer panel */}
        <div className="relative flex flex-col gap-3">
          <Toast toast={toast} />
          <p className="hidden font-mono text-xs font-bold capitalize md:block">
            {noun} {index + 1} of {clues.length}
          </p>
          {!reveal ? (
            <>
              <h2 className="wide hidden text-3xl leading-none font-black uppercase md:block">{setup.clue.prompt}</h2>
              <LiveTier tier={tier} tiers={tiersFor(!!pace, setup.clue.stepLabels)} hint={paidHint} />
              {picking && clue.options ? (
                <PickButtons options={clue.options} picked={picked} disabled={checking} onPick={pick} />
              ) : (
                <input
                  ref={inputRef}
                  value={guess}
                  onChange={(e) => setGuess(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      // Keep this Enter from also reaching the window listener and skipping the reveal.
                      e.stopPropagation();
                      submit();
                    }
                  }}
                  placeholder={setup.clue.placeholder}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  maxLength={80}
                  aria-label="Your answer"
                  className="brut w-full rounded-2xl bg-paper px-4 py-3 text-lg font-bold outline-none focus:bg-white"
                />
              )}
              <div className="flex flex-wrap items-center gap-2">
                {!picking && (
                  <button
                    type="button"
                    onClick={submit}
                    disabled={checking}
                    className="brut-sm press rounded-full bg-pop px-5 py-2 font-extrabold text-paper disabled:opacity-60"
                  >
                    {checking ? "Checking…" : "Guess ↵"}
                  </button>
                )}
                {/* A hint's initials would give a pick away. */}
                {!picking && setup.clue.hint?.button !== false && (
                  <button
                    type="button"
                    onClick={() => askHint()}
                    disabled={!!hint}
                    className="brut-sm press rounded-full bg-daily px-4 py-2 text-sm font-extrabold disabled:opacity-50"
                  >
                    💡 Hint (½ points)
                  </button>
                )}
                {pace && step < lastStep && (
                  <button type="button" onClick={nextPhoto} className="brut-sm press rounded-full bg-daily px-4 py-2 text-sm font-extrabold">
                    {ladder ? "Next photo →" : "Zoom out →"}
                  </button>
                )}
                <button type="button" onClick={() => finishClue(false)} className="brut-sm press rounded-full bg-paper px-4 py-2 text-sm font-extrabold">
                  Skip
                </button>
              </div>
              <p className="font-mono text-[11px] text-ink-soft">
                {picking ? "One pick, half points · keys 1 to 4 work too" : `${MAX_GUESSES - guesses} guess${MAX_GUESSES - guesses === 1 ? "" : "es"} left`} · {setup.clue.rule}
              </p>
            </>
          ) : (
            <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col gap-3">
              {lastAnswer && <TierBadge answer={lastAnswer} big />}
              <p className="text-lg font-bold">
                {lastAnswer?.correct
                  ? `Got it ${lastAnswer.step ? setup.clue.stepLabels ? `on the ${setup.clue.stepLabels[lastAnswer.step - 1]?.toLowerCase() ?? "last view"}` : `on the ${["first", "second", "third", "fourth", "fifth", "sixth"][lastAnswer.step - 1]} photo` : `in ${lastAnswer.seconds.toFixed(1)}s`}${lastAnswer.hint ? " with a hint (half points)" : lastAnswer.picked ? " (picked, half points)" : ""}.`
                  : shown
                    ? `That was ${plain(shown.name)}.`
                    : "…"}
              </p>
              {picking && clue.options && (
                <PickButtons options={clue.options} picked={picked} answer={shown ? plain(shown.name) : undefined} disabled onPick={() => {}} />
              )}
              {lastAnswer?.forgiven && shown && (
                <p className="w-fit rounded-xl border-2 border-dashed border-ink bg-paper px-3 py-1.5 font-mono text-xs font-bold">
                  “{lastAnswer.typed}” → {plain(shown.name)} · typo forgiven
                </p>
              )}
              <button type="button" onClick={next} className="brut press w-fit rounded-full bg-ink px-6 py-3 font-extrabold text-paper">
                {index + 1 < clues.length ? `Next ${noun} ↵` : "See my score ↵"}
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}

/** A pick round's four names. Once the clue ends, the answer turns green and a wrong pick red. */
function PickButtons({
  options,
  picked,
  answer,
  disabled,
  onPick,
}: {
  options: string[];
  picked: string | null;
  /** The answer, once the clue has ended. */
  answer?: string;
  disabled?: boolean;
  onPick: (name: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {options.map((name, i) => {
        const right = answer !== undefined && name === answer;
        const wrong = answer !== undefined && name === picked && !right;
        const waiting = answer === undefined && name === picked;
        const faded = answer !== undefined && !right && !wrong;
        return (
          <button
            key={name}
            type="button"
            disabled={disabled}
            onClick={() => onPick(name)}
            className={`brut-sm press flex items-center gap-2 rounded-2xl px-4 py-3 text-left font-extrabold disabled:cursor-default ${
              right ? "bg-sports" : wrong ? "bg-casino text-paper" : waiting ? "bg-daily" : "bg-paper"
            } ${faded ? "opacity-50" : ""}`}
          >
            <span className="font-mono text-[11px] opacity-60">{i + 1}</span>
            <span className="min-w-0 flex-1 leading-tight">{name}</span>
            {right && <span aria-label="the answer">✓</span>}
            {wrong && <span aria-label="your pick">✕</span>}
          </button>
        );
      })}
    </div>
  );
}

/** "Wrong person or bad photo?" Enough reports take a photo out of play until it's checked. */
function ReportPhoto({ id, onReport }: { id: string; onReport: (id: string) => void }) {
  const [sent, setSent] = useState<string | null>(null);
  if (sent === id) return <span>Thanks, reported</span>;
  return (
    <button
      type="button"
      className="underline"
      onClick={() => {
        setSent(id);
        onReport(id);
      }}
      title="Wrong answer, someone else in the frame, or a bad photo? Let us know."
    >
      ⚑ Report photo
    </button>
  );
}
