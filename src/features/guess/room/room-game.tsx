"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { burst } from "@/components/motion/burst";
import { GameHeader } from "@/components/games/game-header";
import { Toast, useToast } from "@/components/games/toast";
import { readJSON, writeJSON } from "@/lib/storage";
import { useHydrated } from "@/lib/use-hydrated";
import { LadderStrip } from "../components/ladder";
import { TileCover } from "../components/tile-cover";
import { clockFor, focusOrigin, pacingFor, revealFrame, stepAt } from "../logic";
import { clueUrl } from "../media";
import { SETUPS, plural, type GuessSetup, type GuessSlug } from "../setups";
import { ROOM, roomHref, type PastPhoto, type PublicPlayer, type Reply, type RoomView } from "./logic";
import { NAME_KEY, useRoom } from "./use-room";

/*
 * A live room on one phone: pick a nickname, wait in the lobby (the host sets
 * the photos and target and starts), then race everyone on the same photos,
 * and see the results. The room server runs the clock and judges answers.
 */

const plain = (name: string) => name.replace(/\s*\(.*\)$/, "");
const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function RoomGame({ code }: { code: string }) {
  const hydrated = useHydrated();
  if (!hydrated) return <Shell title="Live room" />;
  return <Room code={code} />;
}

function Shell({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-6 pb-10 sm:px-6">
      <GameHeader title={title} backHref="/guess" backLabel="Guess" />
      {children ?? <div className="h-[360px] animate-pulse rounded-[32px] bg-paper-deep" />}
    </div>
  );
}

function Room({ code }: { code: string }) {
  const [name, setName] = useState<string | null>(() => readJSON<string>(NAME_KEY));
  const [joining, setJoining] = useState(name !== null);
  if (!joining || name === null) {
    return (
      <Shell title="Join the room">
        <NameForm
          code={code}
          initial={name ?? ""}
          onJoin={(n) => {
            writeJSON(NAME_KEY, n);
            setName(n);
            setJoining(true);
          }}
        />
      </Shell>
    );
  }
  return <Connected code={code} name={name} onRename={() => setJoining(false)} />;
}

function NameForm({ code, initial, onJoin }: { code: string; initial: string; onJoin: (name: string) => void }) {
  const [value, setValue] = useState(initial);
  const name = value.replace(/\s+/g, " ").trim().slice(0, ROOM.nameMax);
  return (
    <form
      className="brut flex flex-col gap-4 rounded-[28px] bg-faces p-6 sm:p-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (name) onJoin(name);
      }}
    >
      <p className="font-mono text-xs font-bold">Room {code}</p>
      <h2 className="wide text-3xl font-black uppercase">Pick a nickname</h2>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={ROOM.nameMax}
        autoFocus
        autoComplete="nickname"
        placeholder="Your name in this room"
        aria-label="Nickname"
        className="brut w-full max-w-sm rounded-2xl bg-paper px-4 py-3 text-lg font-bold outline-none focus:bg-white"
      />
      <button type="submit" disabled={!name} className="brut press w-fit rounded-full bg-pop px-8 py-3 text-lg font-extrabold text-paper disabled:opacity-50">
        Join →
      </button>
    </form>
  );
}

function Connected({ code, name, onRename }: { code: string; name: string; onRename: () => void }) {
  const { toast, show } = useToast();
  const [feedback, setFeedback] = useState<{ index: number; reply: Reply } | null>(null);
  const [shake, setShake] = useState(0);
  const { status, room, you, refusal, send, serverNow } = useRoom(code, name, (reply) => {
    if (reply.t === "wrong") {
      setShake((s) => s + 1);
      show("Not them", 900);
    } else if (reply.t === "wait") show("Wait a moment…", 700);
    else if (reply.t === "refused") show(reply.message, 2000);
    if (reply.t === "correct" || reply.t === "wrong") setFeedback({ index: reply.index, reply });
  });

  if (status === "refused" || status === "closed" || status === "replaced") {
    const message =
      status === "replaced" ? "You joined this room from another tab or device." : status === "closed" ? "This room has closed." : refusal || "Couldn’t join this room.";
    return (
      <Shell title="Live room">
        <section className="brut flex flex-col gap-4 rounded-[28px] bg-paper p-6 sm:p-8">
          <h2 className="wide text-2xl font-black uppercase">{message}</h2>
          <div className="flex flex-wrap gap-3">
            <Link href="/guess/room" className="brut press rounded-full bg-pop px-6 py-3 font-extrabold text-paper">
              Join another room
            </Link>
            <Link href="/guess" className="brut press rounded-full bg-paper px-6 py-3 font-extrabold">
              Back to Guess
            </Link>
          </div>
        </section>
      </Shell>
    );
  }

  if (!room || !you) {
    return (
      <Shell title="Live room">
        <p className="font-mono text-sm font-bold">{status === "lost" ? "Can’t reach the room, trying again…" : `Joining room ${code}…`}</p>
      </Shell>
    );
  }

  const setup = SETUPS[room.section as GuessSlug];
  if (!setup) return <Shell title="Live room" />;
  const lost = status === "lost" && <p className="rounded-xl bg-casino px-3 py-2 font-mono text-xs font-bold text-paper">Connection lost, reconnecting…</p>;

  if (room.phase === "lobby") {
    return (
      <Shell title={setup.name}>
        {lost}
        <Lobby room={room} you={you} setup={setup} send={send} onRename={onRename} toast={toast} show={show} />
      </Shell>
    );
  }
  if (room.phase === "over" || room.phase === "closed") {
    return (
      <Shell title={setup.name}>
        <Over room={room} you={you} setup={setup} />
      </Shell>
    );
  }
  return (
    <Play
      key={room.photo?.index ?? room.last?.id}
      room={room}
      you={you}
      setup={setup}
      send={send}
      serverNow={serverNow}
      feedback={feedback && feedback.index === room.photo?.index ? feedback.reply : null}
      shake={shake}
      toast={toast}
      lost={lost}
    />
  );
}

/* ---------- Lobby ---------- */

function Lobby({
  room,
  you,
  setup,
  send,
  onRename,
  toast,
  show,
}: {
  room: RoomView;
  you: string;
  setup: GuessSetup;
  send: ReturnType<typeof useRoom>["send"];
  onRename: () => void;
  toast: ReturnType<typeof useToast>["toast"];
  show: ReturnType<typeof useToast>["show"];
}) {
  const host = room.hostId === you;
  const hostName = room.players.find((p) => p.id === room.hostId)?.name ?? "the host";
  const ready = room.players.filter((p) => p.connected).length >= ROOM.minPlayers;
  const { photos, target } = room.settings;
  const link = `${window.location.origin}${roomHref(room.code)}`;
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: `${setup.name}: live room`, text: `Join my ${setup.short} room, code ${room.code}`, url: link });
      await navigator.clipboard.writeText(link);
      show("Link copied", 1200);
    } catch {
      // Share sheet dismissed.
    }
  };

  return (
    <>
      <section className={`brut relative rounded-[28px] p-6 sm:p-8 ${setup.bg}`}>
        <Toast toast={toast} />
        <p className="font-mono text-xs font-bold">Live room · {room.label}</p>
        <p className="mt-2 font-display text-[clamp(3.5rem,16vw,6rem)] leading-none tracking-[0.12em]">{room.code}</p>
        <p className="mt-2 max-w-xl text-sm font-medium">
          Friends open <span className="font-mono font-bold break-all">{link.replace(/^https?:\/\//, "")}</span> or go to Guess → Play with friends and type the code.
        </p>
        <button type="button" onClick={share} className="brut-sm press mt-4 rounded-full bg-paper px-5 py-2 font-extrabold">
          Share invite link
        </button>
      </section>

      <section className="brut rounded-[28px] bg-paper p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2 className="wide text-2xl font-black uppercase">Players</h2>
          <span className="font-mono text-xs font-bold">
            {room.players.length} of {ROOM.maxPlayers}
          </span>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2">
          {room.players.map((p) => (
            <li key={p.id} className={`brut-sm rounded-full px-4 py-1.5 font-extrabold ${p.id === you ? "bg-daily" : "bg-paper"} ${p.connected ? "" : "opacity-50"}`}>
              {p.id === room.hostId && <span title="Host">👑 </span>}
              {p.name}
              {p.id === you && <span className="font-mono text-[10px]"> (you)</span>}
            </li>
          ))}
        </ul>
        <button type="button" onClick={onRename} className="mt-3 font-mono text-[11px] font-bold text-ink-soft underline">
          Change my nickname
        </button>
      </section>

      <section className="brut rounded-[28px] bg-paper p-6 sm:p-8">
        <h2 className="wide text-2xl font-black uppercase">Rules</h2>
        <p className="mt-2 max-w-2xl text-sm font-medium">
          Everyone sees the same {setup.clue.ladder ? "photos" : setup.clue.noun} at the same moment
          {setup.clue.ladder ? `, a new photo of the ${setup.clue.noun} every ${setup.clue.ladder.stepSeconds} seconds` : ""}. The first correct answer gets the
          point. First to {target} wins; if the {photos} {plural(setup)} run out, the highest score wins and a tie goes to sudden death. Small typos are
          forgiven; after a wrong guess there’s a 1-second pause.
        </p>
        {host ? (
          <div className="mt-4 flex flex-col gap-4">
            <div>
              <p className="font-display text-sm">{setup.clue.noun[0].toUpperCase() + setup.clue.noun.slice(1)}s</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {room.choices.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={photos === n}
                    onClick={() => send({ t: "settings", photos: n, target })}
                    className={`brut-sm press rounded-full px-4 py-1.5 font-extrabold ${photos === n ? "bg-ink text-paper" : "bg-paper"}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="font-display text-sm">First to</p>
              <div className="mt-1.5 flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Lower target"
                  disabled={target <= 1}
                  onClick={() => send({ t: "settings", photos, target: target - 1 })}
                  className="brut-sm press size-10 rounded-full bg-paper text-xl font-extrabold disabled:opacity-40"
                >
                  −
                </button>
                <span className="w-10 text-center font-display text-3xl">{target}</span>
                <button
                  type="button"
                  aria-label="Raise target"
                  disabled={target >= photos}
                  onClick={() => send({ t: "settings", photos, target: target + 1 })}
                  className="brut-sm press size-10 rounded-full bg-paper text-xl font-extrabold disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>
            <button
              type="button"
              disabled={!ready}
              onClick={() => send({ t: "start" })}
              className="brut press w-fit rounded-full bg-pop px-8 py-3 text-lg font-extrabold text-paper disabled:opacity-50"
            >
              {ready ? "Start the game →" : "Waiting for a friend to join…"}
            </button>
          </div>
        ) : (
          <p className="mt-4 font-mono text-sm font-bold">
            {photos} {plural(setup)} · first to {target} · waiting for {hostName} to start…
          </p>
        )}
      </section>
    </>
  );
}

/* ---------- Playing ---------- */

function Scoreboard({ players, you, target, solved = [] }: { players: PublicPlayer[]; you: string; target: number; solved?: string[] }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return (
    <ul className="flex flex-wrap gap-2" aria-label={`Scores, first to ${target}`}>
      {sorted.map((p) => (
        <motion.li
          layout
          key={p.id}
          className={`brut-sm flex items-center gap-2 rounded-full px-3 py-1 text-sm font-extrabold ${p.id === you ? "bg-daily" : "bg-paper"} ${p.connected ? "" : "opacity-50"}`}
        >
          {p.name}
          <span className="rounded-full bg-ink px-2 font-display text-xs text-paper">{p.score}</span>
          {solved.includes(p.id) && <span aria-label="got it">✓</span>}
        </motion.li>
      ))}
    </ul>
  );
}

function Play({
  room,
  you,
  setup,
  send,
  serverNow,
  feedback,
  shake,
  toast,
  lost,
}: {
  room: RoomView;
  you: string;
  setup: GuessSetup;
  send: ReturnType<typeof useRoom>["send"];
  serverNow: () => number;
  feedback: Reply | null;
  shake: number;
  toast: ReturnType<typeof useToast>["toast"];
  lost: React.ReactNode;
}) {
  const photo = room.photo;
  const last = room.phase === "reveal" ? room.last : null;
  const [now, setNow] = useState(serverNow);
  const [loaded, setLoaded] = useState(false);
  const clock = clockFor(setup);
  const ladder = setup.clue.ladder;
  /** A ladder photo tapped to look at again (`at`: the step it was tapped during, -1 once revealed). */
  const [viewing, setViewing] = useState<{ at: number; i: number } | null>(null);
  const [guess, setGuess] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  /** When the photo first showed on this screen (performance.now), for this player's own answer times. */
  const shownAt = useRef<number | null>(null);

  // Clock: redraw often enough for a smooth sharpen and countdown.
  useEffect(() => {
    const id = window.setInterval(() => setNow(serverNow()), 50);
    return () => window.clearInterval(id);
  }, [serverNow]);

  const elapsed = photo ? now - photo.at : 0;
  const visible = photo && elapsed >= 0 && loaded;

  const startsAt = photo?.at;
  useEffect(() => {
    if (!visible || startsAt === undefined) return;
    // Timed from when it actually showed here: on time, or once it loaded if that was later.
    shownAt.current = performance.now() - Math.min(Math.max(0, serverNow() - startsAt), 200);
    inputRef.current?.focus({ preventScroll: true });
  }, [visible, startsAt, serverNow]);

  // The next photo downloads during the pause before it; a ladder's later photos while its first is on screen.
  useEffect(() => {
    if (room.preload) new Image().src = clueUrl(room.preload);
  }, [room.preload]);
  const ladderKeys = photo?.steps?.join(",");
  useEffect(() => {
    for (const key of ladderKeys?.split(",") ?? []) new Image().src = clueUrl(key);
  }, [ladderKeys]);

  const got = feedback?.t === "correct";
  useEffect(() => {
    if (!last) return;
    if (last.winners.some((w) => w.id === you)) {
      const rect = inputRef.current?.getBoundingClientRect();
      burst({ x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2, y: rect ? rect.top : window.innerHeight / 2, count: 26 });
    }
  }, [last, you]);

  const submit = () => {
    const text = guess.trim();
    if (!photo || !text || got || !visible) return;
    const ms = shownAt.current === null ? elapsed : performance.now() - shownAt.current;
    send({ t: "guess", index: photo.index, text, ms });
    setGuess("");
  };

  const image = photo?.image ?? last?.image;
  const index = photo?.index ?? room.played - 1;
  const seconds = Math.max(0, elapsed) / 1000;
  const left = Math.max(0, clock - seconds);
  const frame = last ? { blur: 0, zoom: 1, visible: true } : revealFrame(setup.clue.reveal, seconds, clock, setup.clue.zoom);
  // A photo ladder: the newest photo shows large unless one in the strip was tapped.
  const steps = photo?.steps ?? last?.steps?.map((p) => p.image) ?? [];
  const step = ladder ? (last ? steps.length : Math.min(steps.length || 1, stepAt(ladder, seconds))) : 0;
  const viewIdx = !ladder ? 0 : viewing && viewing.at === (last ? -1 : step) ? viewing.i : last ? 0 : step - 1;
  const shownImage = ladder ? (steps[viewIdx] ?? image) : image;
  const credited = last && ladder && last.steps?.[viewIdx] ? { ...last, credit: last.steps[viewIdx].credit } : last;
  // A logo (Guess the Brand) sits flat under tiles instead of zooming.
  const tiles = photo ? photo.tiles : last?.tiles;
  const pace = pacingFor(setup);
  const countdown = photo && elapsed < 0 ? Math.ceil(-elapsed / 1000) : 0;
  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.name ?? "Someone";
  const solvedByOthers = room.solved.filter((id) => id !== you);
  const label = room.sudden ? "Sudden death" : `${setup.clue.noun[0].toUpperCase()}${setup.clue.noun.slice(1)} ${index + 1} of ${room.settings.photos}`;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-4 pb-8 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="wide text-xl leading-none font-black uppercase sm:text-2xl">{setup.name}</h1>
        <span className={`brut-sm rounded-full px-3 py-1 font-mono text-[11px] font-bold ${room.sudden ? "bg-casino text-paper" : setup.bg}`}>
          Room {room.code} · {label} · first to {room.settings.target}
        </span>
      </div>
      {lost}
      <Scoreboard players={room.players} you={you} target={room.settings.target} solved={room.solved} />

      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="relative mx-auto w-full max-w-[min(100%,calc(100dvh-340px))]">
          <motion.div
            className="brut relative aspect-square overflow-hidden rounded-[28px] bg-ink"
            animate={{ x: shake % 2 ? [0, -12, 10, -6, 0] : [0, 12, -10, 6, 0] }}
            transition={{ x: { duration: 0.35 } }}
          >
            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clueUrl(shownImage!)}
                alt={last ? plain(last.name) : `Mystery ${setup.clue.noun}`}
                draggable={false}
                onLoad={() => setLoaded(true)}
                className={`size-full select-none ${tiles ? "bg-white object-contain p-[12%]" : `object-cover ${ladder || setup.clue.reveal === "zoom" ? "object-center" : "object-top"}`}`}
                style={{
                  filter: `blur(${frame.blur}px)`,
                  transform: `scale(${tiles ? 1 : frame.zoom})`,
                  opacity: last || (visible && frame.visible) ? 1 : 0,
                  transformOrigin: setup.clue.reveal === "zoom" ? focusOrigin(photo?.focus) : "50% 28%",
                  transition: last ? "filter 0.4s, transform 0.5s" : "filter 0.12s linear, transform 0.12s linear",
                }}
              />
            )}
            {tiles && image && <TileCover id={photo?.image ?? last?.image ?? ""} step={last ? Infinity : pace ? stepAt(pace, seconds) : 1} steps={pace?.steps ?? 4} />}
            {countdown > 0 && (
              <motion.span
                key={countdown}
                initial={{ scale: 1.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="absolute inset-0 grid place-items-center font-display text-8xl text-paper"
              >
                {countdown}
              </motion.span>
            )}
            {photo && !countdown && !loaded && <span className="absolute inset-0 grid place-items-center font-mono text-sm font-bold text-paper">Loading…</span>}
            {photo && visible && (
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
                  strokeDasharray={`${(left / clock) * 94.2} 94.2`}
                  transform="rotate(-90 20 20)"
                />
                <text x="20" y="21" textAnchor="middle" dominantBaseline="middle" fill="#f3ede2" fontSize="12" fontWeight="800" fontFamily="var(--font-bungee)">
                  {Math.ceil(left)}
                </text>
              </svg>
            )}
            <AnimatePresence>
              {last && (
                <motion.div
                  className="absolute inset-x-0 bottom-0 p-4 text-paper"
                  style={{ background: "linear-gradient(transparent, rgba(20,20,20,0.92))" }}
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                >
                  <p className="font-display text-2xl leading-tight sm:text-3xl">{plain(last.name)}</p>
                  <p className="font-mono text-[11px] font-bold opacity-80">{last.tag}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
          {ladder && steps.length > 0 && (visible || last) && (
            <LadderStrip
              images={steps}
              slots={steps.length}
              step={step}
              viewing={viewIdx}
              onView={(i) => setViewing({ at: last ? -1 : step, i })}
              secondsToNext={!last && step < steps.length ? step * ladder.stepSeconds - seconds : null}
              revealed={last?.steps}
            />
          )}
          {credited && <Credit photo={credited} />}
        </div>

        <div className="relative flex flex-col gap-3">
          <Toast toast={toast} />
          {last ? (
            <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col gap-2">
              {last.winners.length ? (
                last.winners.map((w) => (
                  <p key={w.id} className="text-2xl font-black">
                    {w.id === you ? "You got it" : `${nameOf(w.id)} got it`} in {secs(w.ms)}
                    {w.forgiven && <span className="ml-2 font-mono text-xs font-bold">(typo forgiven)</span>}
                  </p>
                ))
              ) : (
                <p className="text-2xl font-black">Nobody got it.</p>
              )}
              {last.winners.length > 1 && <p className="font-mono text-xs font-bold">A dead heat: both score.</p>}
              <p className="font-mono text-xs font-bold text-ink-soft">Next {setup.clue.noun} in a moment…</p>
            </motion.div>
          ) : (
            <>
              <h2 className="wide text-3xl leading-none font-black uppercase">{countdown ? "Get ready" : setup.clue.prompt}</h2>
              {got ? (
                <p className="brut-sm w-fit rounded-xl bg-sports px-4 py-2 font-extrabold">✓ Got it! Checking who was first…</p>
              ) : (
                <>
                  <input
                    ref={inputRef}
                    value={guess}
                    onChange={(e) => setGuess(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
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
                  <button
                    type="button"
                    onClick={submit}
                    disabled={!visible}
                    className="brut-sm press w-fit rounded-full bg-pop px-6 py-2 font-extrabold text-paper disabled:opacity-60"
                  >
                    Guess ↵
                  </button>
                </>
              )}
              {solvedByOthers.length > 0 && !got && (
                <p className="font-mono text-xs font-bold">{solvedByOthers.map(nameOf).join(", ")} got it, any faster answers?</p>
              )}
              <p className="font-mono text-[11px] text-ink-soft">{setup.clue.rule} · 1-second pause after a wrong guess</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Credit({ photo }: { photo: PastPhoto }) {
  if (!photo.credit.artist && !photo.credit.license) return null;
  return (
    <p className="mt-2 font-mono text-[10px] text-ink-soft">
      Photo:{" "}
      <a href={photo.credit.source} target="_blank" rel="noreferrer" className="underline">
        {photo.credit.artist}
      </a>{" "}
      ·{" "}
      {photo.credit.licenseUrl ? (
        <a href={photo.credit.licenseUrl} target="_blank" rel="noreferrer" className="underline">
          {photo.credit.license}
        </a>
      ) : (
        photo.credit.license
      )}{" "}
      · via Wikimedia Commons
    </p>
  );
}

/* ---------- Results ---------- */

function Over({ room, you, setup }: { room: RoomView; you: string; setup: GuessSetup }) {
  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  const winners = room.winners.map((id) => room.players.find((p) => p.id === id)?.name ?? "Someone");
  const won = room.winners.includes(you);
  useEffect(() => {
    if (won) burst({ x: window.innerWidth / 2, y: window.innerHeight / 3, count: 70 });
  }, [won]);
  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.name ?? "Someone";

  return (
    <>
      <section className={`brut rounded-[28px] p-6 sm:p-8 ${setup.bg}`}>
        <p className="font-mono text-xs font-bold">
          Room {room.code} · {room.label} · first to {room.settings.target}
        </p>
        <h2 className="wide mt-2 text-4xl font-black uppercase sm:text-5xl">
          {won ? (winners.length > 1 ? "You share the win!" : "You win!") : winners.length > 1 ? `${winners.join(" & ")} share the win` : `${winners[0] ?? "Nobody"} wins`}
        </h2>
        <ol className="mt-5 flex flex-col gap-2">
          {sorted.map((p, i) => (
            <li key={p.id} className={`brut-sm flex max-w-md items-center gap-3 rounded-2xl px-4 py-2 font-extrabold ${p.id === you ? "bg-daily" : "bg-paper"}`}>
              <span className="w-6 font-display">{i + 1}</span>
              <span className="flex-1">{p.name}</span>
              <span className="font-display">{p.score}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="brut rounded-[28px] bg-paper p-6 sm:p-8">
        <h2 className="wide text-2xl font-black uppercase">The {plural(setup)}</h2>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {room.history.map((h) => (
            <li key={h.id} className="flex flex-col gap-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={clueUrl(h.steps?.at(-1)?.image ?? h.image)}
                alt={plain(h.name)}
                className={`brut-sm aspect-square w-full rounded-2xl object-cover ${h.steps ? "object-center" : "object-top"}`}
              />
              <span className="text-sm leading-tight font-extrabold">{plain(h.name)}</span>
              <span className="font-mono text-[11px] font-bold text-ink-soft">
                {h.winners.length ? h.winners.map((w) => `${w.id === you ? "You" : nameOf(w.id)} ${secs(w.ms)}`).join(" · ") : "Nobody"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href={`/guess/${setup.slug}`} className="brut press rounded-full bg-pop px-6 py-3 font-extrabold text-paper">
          New room
        </Link>
        <Link href="/guess" className="brut press rounded-full bg-paper px-6 py-3 font-extrabold">
          Back to Guess
        </Link>
      </div>
    </>
  );
}
