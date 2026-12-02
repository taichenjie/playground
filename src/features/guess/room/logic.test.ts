import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ROOM,
  answerMs,
  apply,
  newRoom,
  nextWake,
  nickname,
  parseClientMessage,
  parseCode,
  photoChoices,
  roomCode,
  view,
  type Room,
  type RoomClue,
  type RoomEvent,
} from "./logic.ts";

const PEOPLE = ["Taylor Swift", "Lionel Messi", "Serena Williams", "Son Heung-min", "Rafael Nadal", "Simone Biles", "Usain Bolt", "Roger Federer", "Naomi Osaka", "Stephen Curry", "Lewis Hamilton", "Megan Rapinoe", "Kylian Mbappe", "Novak Djokovic", "LeBron James", "Shohei Ohtani", "Lisa Leslie", "Erling Haaland", "Coco Gauff", "Max Verstappen", "Mo Salah", "Sam Kerr", "Tom Brady"];

const clues: RoomClue[] = PEOPLE.map((name, i) => ({
  id: `c${i}`,
  image: `faces/${i}.webp`,
  name,
  tag: "Athlete",
  credit: { artist: "A", license: "CC BY", licenseUrl: "", source: "" },
  answerId: `a${i}`,
  aliases: [],
}));
const names = clues.map((c) => ({ id: c.answerId, name: c.name, aliases: c.aliases }));

const T0 = 1_000_000;

/** Runs events in order, each at its own time, returning the room and every reply. */
function run(room: Room, steps: [number, RoomEvent][]) {
  const replies: { to: string; reply: { t: string } }[] = [];
  for (const [at, e] of steps) {
    const r = apply(room, e, at);
    room = r.room;
    replies.push(...r.replies);
  }
  return { room, replies };
}

const join = (id: string, name = id): RoomEvent => ({ type: "join", name, token: `tok-${id}`, newId: id });
const guess = (playerId: string, text: string, ms: number, index = 0): RoomEvent => ({ type: "guess", playerId, index, text, ms });
const tick: RoomEvent = { type: "tick" };

/** A room with Ana (host), Ben and Cy, started at T0: the first photo starts at T0 + countdown. */
function started(count = clues.length, settings?: { photos: number; target: number }) {
  let room = newRoom("BCDF", "athlete", "Everyone", clues.slice(0, count), names, T0);
  const steps: [number, RoomEvent][] = [
    [T0, join("ana", "Ana")],
    [T0, join("ben", "Ben")],
    [T0, join("cy", "Cy")],
  ];
  if (settings) steps.push([T0, { type: "settings", playerId: "ana", ...settings }]);
  steps.push([T0, { type: "start", playerId: "ana" }]);
  room = run(room, steps).room;
  return { room, at: T0 + ROOM.countdownMs };
}

/** Plays the current photo: `who` answers correctly at `ms`, then the reveal ends. */
function win(room: Room, who: string | null, ms = 2000) {
  const at = room.at;
  const steps: [number, RoomEvent][] = who ? [[at + ms, guess(who, room.clues[room.index].name, ms, room.index)]] : [];
  const end = who ? at + ms + ROOM.graceMs : at + ROOM.clueMs + ROOM.latencyCapMs;
  steps.push([end, tick], [end + ROOM.revealMs, tick]);
  return run(room, steps).room;
}

describe("rooms: joining", () => {
  it("makes the first player host and dedupes names", () => {
    const { room, replies } = run(newRoom("BCDF", "athlete", "Everyone", clues, names, T0), [
      [T0, join("a", "Sam")],
      [T0, join("b", "sam")],
      [T0, join("c", "   ")],
    ]);
    assert.equal(room.hostId, "a");
    assert.deepEqual(
      room.players.map((p) => p.name),
      ["Sam", "sam 2", "Player 3"],
    );
    assert.equal(replies.filter((r) => r.reply.t === "welcome").length, 3);
  });

  it("caps the room at eight and refuses late joiners", () => {
    let room = newRoom("BCDF", "athlete", "Everyone", clues, names, T0);
    for (let i = 0; i < 8; i++) room = apply(room, join(`p${i}`), T0).room;
    const full = apply(room, join("p8"), T0);
    assert.equal(full.room.players.length, 8);
    assert.equal(full.replies[0].reply.t, "refused");
    room = apply(room, { type: "start", playerId: "p0" }, T0).room;
    assert.equal(apply(room, join("late"), T0).replies[0].reply.t, "refused");
  });

  it("lets a dropped player rejoin mid-game with their score", () => {
    const { room: r0, at } = started();
    let room = win(r0, "ben");
    room = apply(room, { type: "leave", playerId: "ben" }, at + 9000).room;
    assert.equal(room.players.find((p) => p.id === "ben")?.connected, false);
    const back = apply(room, { type: "join", name: "whatever", token: "tok-ben", newId: "conn-2" }, at + 9500);
    assert.deepEqual(back.replies[0], { to: "conn-2", reply: { t: "welcome", you: "ben", token: "tok-ben" } });
    assert.equal(back.room.players.find((p) => p.id === "ben")?.score, 1);
    assert.equal(back.room.players.length, 3);
  });

  it("passes host on when the host leaves", () => {
    let { room } = started();
    room = apply(room, { type: "leave", playerId: "ana" }, T0 + 10).room;
    assert.equal(room.hostId, "ben");
    const lobby = run(newRoom("BCDF", "athlete", "Everyone", clues, names, T0), [
      [T0, join("a")],
      [T0, join("b")],
      [T0, { type: "leave", playerId: "a" }],
    ]).room;
    assert.equal(lobby.hostId, "b");
    assert.equal(lobby.players.length, 1);
  });

  it("tidies nicknames", () => {
    assert.equal(nickname("  Ana   Banana  ", [], "P"), "Ana Banana");
    assert.equal(nickname("x".repeat(30), ["x".repeat(16)], "P"), `${"x".repeat(14)} 2`);
  });
});

describe("rooms: settings and start", () => {
  it("defaults to first to 6 of 10", () => {
    assert.deepEqual(newRoom("BCDF", "athlete", "", clues, names, T0).settings, { photos: 10, target: 6 });
  });

  it("offers only photo counts the room has clues for, plus spares", () => {
    assert.deepEqual(photoChoices(23), [5, 10, 15, 20]);
    assert.deepEqual(photoChoices(13), [5, 10]);
    assert.deepEqual(photoChoices(6), [5]);
    assert.deepEqual(newRoom("BCDF", "athlete", "", clues.slice(0, 9), names, T0).settings, { photos: 5, target: 3 });
  });

  it("lets only the host change settings, and moves the target with the photos", () => {
    let room = run(newRoom("BCDF", "athlete", "", clues, names, T0), [
      [T0, join("a")],
      [T0, join("b")],
    ]).room;
    assert.equal(apply(room, { type: "settings", playerId: "b", photos: 5, target: 3 }, T0).replies[0].reply.t, "refused");
    room = apply(room, { type: "settings", playerId: "a", photos: 20, target: 6 }, T0).room;
    assert.deepEqual(room.settings, { photos: 20, target: 11 });
    room = apply(room, { type: "settings", playerId: "a", photos: 20, target: 4 }, T0).room;
    assert.deepEqual(room.settings, { photos: 20, target: 4 });
    assert.equal(apply(room, { type: "settings", playerId: "a", photos: 20, target: 21 }, T0).replies[0].reply.t, "refused");
    assert.equal(apply(room, { type: "settings", playerId: "a", photos: 7, target: 3 }, T0).replies[0].reply.t, "refused");
  });

  it("needs the host and two players to start", () => {
    const solo = apply(newRoom("BCDF", "athlete", "", clues, names, T0), join("a"), T0).room;
    assert.equal(apply(solo, { type: "start", playerId: "a" }, T0).room.phase, "lobby");
    const two = apply(solo, join("b"), T0).room;
    assert.equal(apply(two, { type: "start", playerId: "b" }, T0).room.phase, "lobby");
    const go = apply(two, { type: "start", playerId: "a" }, T0).room;
    assert.equal(go.phase, "photo");
    assert.equal(go.at, T0 + ROOM.countdownMs);
  });
});

describe("rooms: the referee", () => {
  it("ignores guesses before the photo starts and for other photos", () => {
    const { room, at } = started();
    assert.equal(apply(room, guess("ben", "Taylor Swift", 0), at - 1).room, room);
    assert.equal(apply(room, guess("ben", "Taylor Swift", 100, 3), at + 100).room, room);
  });

  it("gives the point to the fastest correct answer after the grace window", () => {
    const { room: r0, at } = started();
    const { room, replies } = run(r0, [
      [at + 2000, guess("ana", "taylor swift", 2000)],
      [at + 2100, guess("ben", "Taylor Swift", 2100)],
      [at + 2000 + ROOM.graceMs, tick],
    ]);
    assert.equal(room.phase, "reveal");
    assert.deepEqual(
      room.players.map((p) => p.score),
      [1, 0, 0],
    );
    assert.deepEqual(
      replies.map((r) => r.reply.t),
      ["correct", "correct"],
    );
    assert.deepEqual(
      room.outcomes[0].winners.map((w) => w.id),
      ["ana"],
    );
  });

  it("lets a faster answer on a slow connection win if it lands in the grace window", () => {
    const { room: r0, at } = started();
    const { room } = run(r0, [
      [at + 2000, guess("ana", "Taylor Swift", 2000)],
      // Ben answered at 1.85s on his screen; it took 0.25s to arrive.
      [at + 2100, guess("ben", "Taylor Swift", 1850)],
      [at + 2000 + ROOM.graceMs, tick],
    ]);
    assert.deepEqual(
      room.outcomes[0].winners.map((w) => [w.id, w.ms]),
      [["ben", 1850]],
    );
  });

  it("caps how much faster than the server a claimed time can be", () => {
    assert.equal(answerMs(0, 5000), 5000 - ROOM.latencyCapMs);
    assert.equal(answerMs(4900, 5000), 4900);
    assert.equal(answerMs(9000, 5000), 5000);
    assert.equal(answerMs(NaN, 5000), 5000);
  });

  it("scores both players in a tie", () => {
    const { room: r0, at } = started();
    const { room } = run(r0, [
      [at + 2000, guess("ana", "Taylor Swift", 2000)],
      [at + 2005, guess("cy", "Taylor Swift", 2005)],
      [at + 2000 + ROOM.graceMs, tick],
    ]);
    assert.deepEqual(
      room.players.map((p) => p.score),
      [1, 0, 1],
    );
  });

  it("forgives small typos as solo does", () => {
    const { room: r0, at } = started();
    const r = apply(r0, guess("ben", "Tayler Swift", 1500), at + 1500);
    assert.deepEqual(r.replies[0].reply, { t: "correct", index: 0, forgiven: true });
  });

  it("pauses a player for a second after a wrong guess", () => {
    const { room: r0, at } = started();
    const { room, replies } = run(r0, [
      [at + 1000, guess("ben", "Ariana Grande", 1000)],
      [at + 1500, guess("ben", "Taylor Swift", 1500)],
      [at + 2000, guess("ben", "Taylor Swift", 2000)],
    ]);
    assert.deepEqual(
      replies.map((r) => r.reply.t),
      ["wrong", "wait", "correct"],
    );
    assert.equal(room.phase, "judging");
  });

  it("reveals with no winner when the clock runs out", () => {
    const { room: r0, at } = started();
    const room = apply(r0, tick, at + ROOM.clueMs + ROOM.latencyCapMs).room;
    assert.equal(room.phase, "reveal");
    assert.deepEqual(room.outcomes[0].winners, []);
    assert.equal(apply(r0, tick, at + ROOM.clueMs).room.phase, "photo");
  });

  it("moves to the next photo after the reveal", () => {
    const { room: r0 } = started();
    const room = win(r0, "ana");
    assert.equal(room.phase, "photo");
    assert.equal(room.index, 1);
    assert.equal(room.correct.length, 0);
  });
});

describe("rooms: winning", () => {
  it("ends as soon as one player reaches the target", () => {
    let { room } = started(undefined, { photos: 5, target: 3 });
    for (let i = 0; i < 3; i++) room = win(room, "cy");
    assert.equal(room.phase, "over");
    assert.deepEqual(room.winners, ["cy"]);
    assert.equal(room.outcomes.length, 3);
  });

  it("gives the win to the highest score when the photos run out", () => {
    let { room } = started(undefined, { photos: 5, target: 3 });
    for (const who of ["ana", "ben", "ana", null, null]) room = win(room, who);
    assert.equal(room.phase, "over");
    assert.deepEqual(room.winners, ["ana"]);
  });

  it("plays sudden death on a tie at the end, then shares the win if the spares run out", () => {
    let { room } = started(8, { photos: 5, target: 3 });
    for (const who of ["ana", "ben", null, null, null]) room = win(room, who);
    assert.equal(room.phase, "photo");
    assert.equal(room.sudden, true);
    assert.equal(room.index, 5);
    const decided = win(room, "ben");
    assert.equal(decided.phase, "over");
    assert.deepEqual(decided.winners, ["ben"]);
    for (const who of [null, null, null]) room = win(room, who);
    assert.equal(room.phase, "over");
    assert.deepEqual(room.winners, ["ana", "ben"]);
  });
});

describe("rooms: what players see", () => {
  it("never shows the name of a photo still in play", () => {
    const { room: r0, at } = started();
    const judging = apply(r0, guess("ana", "Taylor Swift", 1000), at + 1000).room;
    for (const room of [r0, judging]) {
      const v = JSON.stringify(view(room));
      assert.ok(!v.includes("Taylor Swift"), room.phase);
      assert.ok(!v.includes("Lionel Messi"), room.phase);
      assert.ok(!v.includes("tok-"), "tokens stay private");
    }
    assert.deepEqual(view(judging).solved, ["ana"]);
    const reveal = apply(judging, tick, at + 1000 + ROOM.graceMs).room;
    assert.equal(view(reveal).last?.name, "Taylor Swift");
    assert.equal(view(reveal).preload, clues[1].image);
    assert.ok(!JSON.stringify(view(reveal)).includes("Lionel Messi"));
  });

  it("lists every photo in the results", () => {
    let { room } = started(undefined, { photos: 5, target: 3 });
    for (let i = 0; i < 3; i++) room = win(room, "ana");
    const v = view(room);
    assert.deepEqual(
      v.history.map((h) => h.name),
      ["Taylor Swift", "Lionel Messi", "Serena Williams"],
    );
  });
});

describe("rooms: the clock", () => {
  it("asks for ticks at each deadline", () => {
    const { room, at } = started();
    assert.equal(nextWake(room), at + ROOM.clueMs + ROOM.latencyCapMs);
    const judging = apply(room, guess("ana", "Taylor Swift", 1000), at + 1000).room;
    assert.equal(nextWake(judging), at + 1000 + ROOM.graceMs);
  });

  it("closes a room after 30 idle minutes", () => {
    const room = apply(newRoom("BCDF", "athlete", "", clues, names, T0), join("a"), T0).room;
    assert.equal(nextWake(room), T0 + ROOM.idleMs);
    assert.equal(apply(room, tick, T0 + ROOM.idleMs - 1).room.phase, "lobby");
    const closed = apply(room, tick, T0 + ROOM.idleMs).room;
    assert.equal(closed.phase, "closed");
    assert.equal(apply(closed, join("b"), T0 + ROOM.idleMs).replies[0].reply.t, "refused");
  });
});

describe("rooms: messages and codes", () => {
  it("reads only well-formed messages", () => {
    assert.deepEqual(parseClientMessage('{"t":"guess","index":2,"text":"Messi","ms":1200}'), { t: "guess", index: 2, text: "Messi", ms: 1200 });
    assert.deepEqual(parseClientMessage('{"t":"hello","name":"Ana","token":"abc"}'), { t: "hello", name: "Ana", token: "abc" });
    assert.equal(parseClientMessage('{"t":"guess","index":"2","text":"x","ms":1}'), null);
    assert.equal(parseClientMessage("not json"), null);
    assert.equal(parseClientMessage('{"t":"hello","name":"Ana","token":""}'), null);
    assert.equal(parseClientMessage(42), null);
  });

  it("makes and reads four-letter codes", () => {
    let seed = 0;
    const code = roomCode(() => (seed++ % 20) / 20);
    assert.equal(code, "BCDF");
    assert.equal(parseCode(" bc-df "), "BCDF");
    assert.equal(parseCode("ABCD"), null);
    assert.equal(parseCode("BCD"), null);
  });
});
