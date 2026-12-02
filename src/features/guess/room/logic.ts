/*
 * Live Guess rooms: the rules, as a pure state machine. 2 to 8 players on
 * their own devices see the same photos at the same moment; the first correct
 * answer takes the photo's point and the first to the target wins.
 *
 * The room server (workers/rooms, one Cloudflare Durable Object per room)
 * owns a Room and feeds it events: players joining and leaving, the host's
 * settings and start, guesses, and clock ticks. `apply` returns the next Room
 * and any private replies; the server then sends every player `view(room)`.
 * Answers never leave the server before a photo ends.
 *
 * Pure: no timers, randomness or I/O. Times are the server's milliseconds.
 */

import { judge, type Named } from "../../../lib/guess/judge.ts";
import { SECONDS } from "../../../lib/guess/scoring.ts";
import type { Focus, Revealed } from "../logic.ts";

export const ROOM = {
  maxPlayers: 8,
  /** Players needed to start. */
  minPlayers: 2,
  photoChoices: [5, 10, 15, 20] as const,
  defaultPhotos: 10,
  defaultTarget: 6,
  /** Extra photos kept back for sudden death. */
  spares: 3,
  /** 3-2-1 before the first photo. */
  countdownMs: 3000,
  /** Lead time before each later photo, so every phone has the message before it starts. */
  leadMs: 700,
  clueMs: SECONDS * 1000,
  /** Most an answer's time can be corrected for a slow connection. */
  latencyCapMs: 300,
  /** Wait after the first correct answer for a faster one still on its way. */
  graceMs: 300,
  /** Answers this close count as a tie: both score. */
  tieMs: 10,
  /** Pause after a wrong guess before the next one counts. */
  wrongPauseMs: 1000,
  /** Name and photo on screen after each photo. */
  revealMs: 3500,
  /** A room with no activity for this long closes. */
  idleMs: 30 * 60_000,
  nameMax: 16,
};

/** A clue as the room server holds it: the answer's names come along for judging and the reveal. */
export type RoomClue = Revealed & { answerId: string; aliases: string[] };

export type Player = {
  id: string;
  /** Secret kept on the player's device, so a dropped phone rejoins as itself. */
  token: string;
  name: string;
  score: number;
  connected: boolean;
  /** When their last wrong guess arrived (server ms), for the pause between guesses. */
  wrongAt: number;
};

export type Phase = "lobby" | "photo" | "judging" | "reveal" | "over" | "closed";

/** A correct answer to the current photo: `ms` is its corrected time from the photo's start. */
export type Correct = { id: string; ms: number; forgiven: boolean };

/** How one photo went. */
export type Outcome = { index: number; winners: Correct[] };

export type Settings = { photos: number; target: number };

export type Room = {
  code: string;
  section: string;
  /** The filter mix in words, e.g. "Football · Europe". */
  label: string;
  /** Picked once when the room is made: up to 20 photos plus spares, the same for everyone. */
  clues: RoomClue[];
  /** Everyone in the section's library, so a typo isn't forgiven when it's as close to someone else. */
  names: Named[];
  settings: Settings;
  /** How long each photo is in play: 15s, or longer for a photo ladder (Guess the Country). */
  clueMs: number;
  players: Player[];
  hostId: string | null;
  phase: Phase;
  /** The photo in play (or just played). */
  index: number;
  /** When the current photo starts on every screen. */
  at: number;
  /** When the current judging or reveal ends. */
  until: number;
  correct: Correct[];
  outcomes: Outcome[];
  /** Playing on past the planned photos to break a tie at the top. */
  sudden: boolean;
  winners: string[];
  lastActivity: number;
};

export type RoomEvent =
  | { type: "join"; name: string; token: string; newId: string }
  | { type: "leave"; playerId: string }
  | { type: "settings"; playerId: string; photos: number; target: number }
  | { type: "start"; playerId: string }
  | { type: "guess"; playerId: string; index: number; text: string; ms: number }
  | { type: "tick" };

/** Private replies to one player. Everything else reaches players through `view`. */
export type Reply =
  | { t: "welcome"; you: string; token: string }
  | { t: "refused"; message: string }
  | { t: "wrong"; index: number }
  | { t: "wait"; index: number; ms: number }
  | { t: "correct"; index: number; forgiven: boolean };

export type Result = { room: Room; replies: { to: string; reply: Reply }[] };

/* ---------- Making a room ---------- */

/** Photos the host can choose, given how many clues the room holds. */
export const photoChoices = (clues: number) => ROOM.photoChoices.filter((n) => n + ROOM.spares <= clues || n === ROOM.photoChoices[0]);

/** A sensible target for a number of photos: a majority (6 of 10, 3 of 5). */
export const targetFor = (photos: number) => Math.floor(photos / 2) + 1;

/** Fewest clues a room needs: the smallest round, plus one spare. */
export const MIN_CLUES = ROOM.photoChoices[0] + 1;

/** Shortest and longest clock a room accepts per photo. */
export const CLUE_MS_RANGE = [5_000, 60_000] as const;

export function newRoom(code: string, section: string, label: string, clues: RoomClue[], names: Named[], now: number, clueMs: number = ROOM.clueMs): Room {
  const choices: number[] = photoChoices(clues.length);
  const photos = choices.includes(ROOM.defaultPhotos) ? ROOM.defaultPhotos : choices[choices.length - 1];
  return {
    code,
    section,
    label,
    clues,
    names,
    settings: { photos, target: photos === ROOM.defaultPhotos ? ROOM.defaultTarget : targetFor(photos) },
    clueMs: Math.min(CLUE_MS_RANGE[1], Math.max(CLUE_MS_RANGE[0], Math.round(clueMs) || ROOM.clueMs)),
    players: [],
    hostId: null,
    phase: "lobby",
    index: 0,
    at: 0,
    until: 0,
    correct: [],
    outcomes: [],
    sudden: false,
    winners: [],
    lastActivity: now,
  };
}

/** A nickname: trimmed, single-spaced, capped, and different from everyone else's ("Sam", "Sam 2"). */
export function nickname(raw: string, taken: string[], fallback: string) {
  const base = raw.replace(/\s+/g, " ").trim().slice(0, ROOM.nameMax).trim() || fallback;
  const lower = new Set(taken.map((t) => t.toLowerCase()));
  if (!lower.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const name = `${base.slice(0, ROOM.nameMax - String(n).length - 1)} ${n}`;
    if (!lower.has(name.toLowerCase())) return name;
  }
}

/* ---------- Events ---------- */

const ok = (room: Room, replies: Result["replies"] = []): Result => ({ room, replies });
const refuse = (room: Room, to: string, message: string): Result => ok(room, [{ to, reply: { t: "refused", message } }]);
const isHost = (room: Room, id: string) => room.hostId === id;

/**
 * Applies one event. Refused events leave the room as it was. A join's
 * replies go to the event's `newId` (the connection asking), even when
 * it rejoins as an existing player.
 */
export function apply(room: Room, e: RoomEvent, now: number): Result {
  if (room.phase === "closed") return e.type === "join" ? refuse(room, e.newId, "This room has closed.") : ok(room);
  if (e.type === "tick") return tick(room, now);
  const active = { ...room, lastActivity: now };

  switch (e.type) {
    case "join": {
      const back = e.token ? room.players.find((p) => p.token === e.token) : undefined;
      if (back) {
        const players = room.players.map((p) => (p.id === back.id ? { ...p, connected: true } : p));
        const hostId = room.hostId && players.some((p) => p.id === room.hostId && p.connected) ? room.hostId : back.id;
        return ok({ ...active, players, hostId }, [{ to: e.newId, reply: { t: "welcome", you: back.id, token: back.token } }]);
      }
      if (room.phase !== "lobby") return refuse(room, e.newId, "This game has already started.");
      if (room.players.length >= ROOM.maxPlayers) return refuse(room, e.newId, `This room is full (${ROOM.maxPlayers} players).`);
      if (!e.token) return refuse(room, e.newId, "Missing player token.");
      const name = nickname(
        e.name,
        room.players.map((p) => p.name),
        `Player ${room.players.length + 1}`,
      );
      const player: Player = { id: e.newId, token: e.token, name, score: 0, connected: true, wrongAt: -Infinity };
      return ok({ ...active, players: [...room.players, player], hostId: room.hostId ?? player.id }, [
        { to: e.newId, reply: { t: "welcome", you: player.id, token: player.token } },
      ]);
    }

    case "leave": {
      if (!room.players.some((p) => p.id === e.playerId)) return ok(room);
      // In the lobby a player who leaves is gone; mid-game they keep their seat and score.
      const players =
        room.phase === "lobby" ? room.players.filter((p) => p.id !== e.playerId) : room.players.map((p) => (p.id === e.playerId ? { ...p, connected: false } : p));
      const hostId = room.hostId === e.playerId ? (players.find((p) => p.connected)?.id ?? null) : room.hostId;
      return ok({ ...active, players, hostId });
    }

    case "settings": {
      if (!isHost(room, e.playerId)) return refuse(room, e.playerId, "Only the host can change the settings.");
      if (room.phase !== "lobby") return refuse(room, e.playerId, "The game has started.");
      const photos = photoChoices(room.clues.length).find((n) => n === e.photos);
      if (!photos) return refuse(room, e.playerId, "That number of photos isn’t available here.");
      const target = photos !== room.settings.photos && e.target === room.settings.target ? targetFor(photos) : e.target;
      if (!Number.isInteger(target) || target < 1 || target > photos) return refuse(room, e.playerId, `The target must be 1 to ${photos}.`);
      return ok({ ...active, settings: { photos, target } });
    }

    case "start": {
      if (!isHost(room, e.playerId)) return refuse(room, e.playerId, "Only the host can start.");
      if (room.phase !== "lobby") return ok(room);
      if (room.players.filter((p) => p.connected).length < ROOM.minPlayers) return refuse(room, e.playerId, "You need at least one friend in the room.");
      return ok({ ...active, phase: "photo", index: 0, at: now + ROOM.countdownMs, correct: [], outcomes: [], winners: [], sudden: false });
    }

    case "guess":
      return guess(active, room, e, now);
  }
}

function guess(active: Room, room: Room, e: Extract<RoomEvent, { type: "guess" }>, now: number): Result {
  const player = room.players.find((p) => p.id === e.playerId);
  if (!player || e.index !== room.index || (room.phase !== "photo" && room.phase !== "judging")) return ok(room);
  if (room.correct.some((c) => c.id === player.id)) return ok(room);
  const serverMs = now - room.at;
  // Too early, or past the clock (allowing for a slow connection).
  if (serverMs < 0 || serverMs > clueMsOf(room) + ROOM.latencyCapMs) return ok(room);
  const sinceWrong = now - player.wrongAt;
  if (sinceWrong < ROOM.wrongPauseMs) return ok(room, [{ to: player.id, reply: { t: "wait", index: room.index, ms: ROOM.wrongPauseMs - sinceWrong } }]);

  const clue = room.clues[room.index];
  const verdict = judge(e.text.slice(0, 80), { id: clue.answerId, name: clue.name, aliases: clue.aliases }, room.names);
  if (!verdict.correct) {
    const players = room.players.map((p) => (p.id === player.id ? { ...p, wrongAt: now } : p));
    return ok({ ...active, players }, [{ to: player.id, reply: { t: "wrong", index: room.index } }]);
  }
  const ms = answerMs(e.ms, serverMs);
  if (ms > clueMsOf(room)) return ok(room);
  const correct = [...room.correct, { id: player.id, ms, forgiven: verdict.forgiven }];
  // The first correct answer opens a short window for a faster one still on its way.
  const next: Room = room.phase === "photo" ? { ...active, phase: "judging", until: now + ROOM.graceMs, correct } : { ...active, correct };
  return ok(next, [{ to: player.id, reply: { t: "correct", index: room.index, forgiven: verdict.forgiven } }]);
}

/**
 * An answer's time: what the player's own screen measured from the moment
 * the photo appeared there, but never more than `latencyCapMs` faster than
 * the server saw it (so a slow connection is forgiven, a made-up time isn't).
 */
export function answerMs(clientMs: number, serverMs: number) {
  const claimed = Number.isFinite(clientMs) ? clientMs : serverMs;
  return Math.round(Math.min(serverMs, Math.max(serverMs - ROOM.latencyCapMs, claimed)));
}

/* ---------- The clock ---------- */

/** The room's clock per photo (rooms made before it was set use the standard 15s). */
const clueMsOf = (room: Room) => room.clueMs ?? ROOM.clueMs;

function tick(room: Room, now: number): Result {
  switch (room.phase) {
    case "lobby":
    case "over":
      return ok(now - room.lastActivity >= ROOM.idleMs ? { ...room, phase: "closed" } : room);
    case "photo":
      if (now - room.at < clueMsOf(room) + ROOM.latencyCapMs) return ok(room);
      return ok(award(room, now));
    case "judging":
      return ok(now >= room.until ? award(room, now) : room);
    case "reveal":
      return ok(now >= room.until ? afterReveal(room, now) : room);
    default:
      return ok(room);
  }
}

/** Ends the current photo: the fastest correct answer (and any within `tieMs` of it) scores. */
function award(room: Room, now: number): Room {
  const best = Math.min(...room.correct.map((c) => c.ms));
  const winners = room.correct.filter((c) => c.ms - best <= ROOM.tieMs).sort((a, b) => a.ms - b.ms);
  const players = room.players.map((p) => (winners.some((w) => w.id === p.id) ? { ...p, score: p.score + 1 } : p));
  return {
    ...room,
    players,
    phase: "reveal",
    until: now + ROOM.revealMs,
    outcomes: [...room.outcomes, { index: room.index, winners }],
  };
}

/** Leaders by score. */
const leaders = (room: Room) => {
  const top = Math.max(...room.players.map((p) => p.score));
  return { top, ids: room.players.filter((p) => p.score === top).map((p) => p.id) };
};

/**
 * After a reveal: the game ends when one player leads and has reached the
 * target, or the planned photos are done. A tie at the top plays on with the
 * spare photos (sudden death); if they run out, the leaders share the win.
 */
function afterReveal(room: Room, now: number): Room {
  const { top, ids } = leaders(room);
  const played = room.index + 1;
  const left = played < room.clues.length;
  const decided = ids.length === 1 && (top >= room.settings.target || played >= room.settings.photos);
  if (decided || !left) return { ...room, phase: "over", winners: ids, correct: [] };
  const sudden = played >= room.settings.photos || (top >= room.settings.target && ids.length > 1);
  return { ...room, phase: "photo", index: played, at: now + ROOM.leadMs, correct: [], sudden };
}

/** When the server next needs a tick, or null when nothing is timed. */
export function nextWake(room: Room): number | null {
  switch (room.phase) {
    case "lobby":
    case "over":
      return room.lastActivity + ROOM.idleMs;
    case "photo":
      return room.at + clueMsOf(room) + ROOM.latencyCapMs;
    case "judging":
    case "reveal":
      return room.until;
    default:
      return null;
  }
}

/* ---------- What players see ---------- */

export type PublicPlayer = { id: string; name: string; score: number; connected: boolean };
type Shown = Pick<RoomClue, "id" | "image" | "name" | "tag" | "credit" | "steps" | "tiles">;
export type PastPhoto = Shown & { winners: Correct[] };

export type RoomView = {
  code: string;
  section: string;
  label: string;
  phase: Phase;
  hostId: string | null;
  settings: Settings;
  /** Photo counts the host can pick. */
  choices: number[];
  players: PublicPlayer[];
  /** The photo in play: its image only (a ladder's photo keys, in order), and when it starts and ends on every screen. */
  photo: { index: number; image: string; steps?: string[]; focus?: Focus; tiles?: true; at: number; ends: number } | null;
  /** Players who have answered the current photo correctly (during the short judging window). */
  solved: string[];
  /** The photo just played, with its name, while it's revealed. */
  last: PastPhoto | null;
  /** The next photo's image, to download before it starts. */
  preload: string | null;
  played: number;
  sudden: boolean;
  winners: string[];
  /** Every photo played so far, for the results. */
  history: PastPhoto[];
};

const shown = (c: RoomClue): Shown => ({ id: c.id, image: c.image, name: c.name, tag: c.tag, credit: c.credit, ...(c.steps ? { steps: c.steps } : {}), ...(c.tiles ? { tiles: true as const } : {}) });

/** The room as every player sees it. Never includes the name of a photo still in play. */
export function view(room: Room): RoomView {
  const inPlay = room.phase === "photo" || room.phase === "judging";
  const history = room.outcomes.map((o) => ({ ...shown(room.clues[o.index]), winners: o.winners }));
  const clue = room.clues[room.index];
  const upcoming = room.phase === "reveal" ? room.clues[room.index + 1] : undefined;
  return {
    code: room.code,
    section: room.section,
    label: room.label,
    phase: room.phase,
    hostId: room.hostId,
    settings: room.settings,
    choices: photoChoices(room.clues.length),
    players: room.players.map(({ id, name, score, connected }) => ({ id, name, score, connected })),
    photo:
      inPlay && clue
        ? { index: room.index, image: clue.image, steps: clue.steps?.map((s) => s.image), ...(clue.focus ? { focus: clue.focus } : {}), ...(clue.tiles ? { tiles: true as const } : {}), at: room.at, ends: room.at + clueMsOf(room) }
        : null,
    solved: room.phase === "judging" ? room.correct.map((c) => c.id) : [],
    last: room.phase === "reveal" || room.phase === "over" ? (history[history.length - 1] ?? null) : null,
    preload: upcoming?.image ?? null,
    played: room.outcomes.length,
    sudden: room.sudden,
    winners: room.winners,
    history: room.phase === "over" ? history : [],
  };
}

/* ---------- Messages ---------- */

/** What a phone sends the room server. */
export type ClientMessage =
  | { t: "hello"; name: string; token: string }
  | { t: "ping"; c: number }
  | { t: "settings"; photos: number; target: number }
  | { t: "start" }
  | { t: "guess"; index: number; text: string; ms: number };

/** What the room server sends a phone. */
export type ServerMessage = Reply | { t: "pong"; c: number; s: number } | { t: "room"; room: RoomView };

/** Reads a phone's message, or null if it isn't one. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== "string" || raw.length > 2000) return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object") return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : null);
  switch (m.t) {
    case "hello": {
      const name = str(m.name, 40);
      const token = str(m.token, 64);
      return name !== null && token ? { t: "hello", name, token } : null;
    }
    case "ping": {
      const c = num(m.c);
      return c === null ? null : { t: "ping", c };
    }
    case "settings": {
      const photos = num(m.photos);
      const target = num(m.target);
      return photos === null || target === null ? null : { t: "settings", photos, target };
    }
    case "start":
      return { t: "start" };
    case "guess": {
      const index = num(m.index);
      const text = str(m.text, 80);
      const ms = num(m.ms);
      return index === null || text === null || ms === null ? null : { t: "guess", index, text, ms };
    }
    default:
      return null;
  }
}

/* ---------- Room codes ---------- */

/** Letters for room codes: no vowels (no accidental words) and nothing easy to misread. */
export const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";
export const CODE = /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/;

export function roomCode(rand: () => number) {
  return Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(rand() * CODE_LETTERS.length)]).join("");
}

/** A room's page on the site. */
export const roomHref = (code: string) => `/guess/room?code=${code}`;

/** A typed code, tidied: "bc d f" → "BCDF", or null. */
export function parseCode(raw: string) {
  const code = raw.toUpperCase().replace(/[^A-Z]/g, "");
  return CODE.test(code) ? code : null;
}
