/*
 * The live Guess rooms server. Each room is one Durable Object, named by its
 * 4-letter code, that holds the players, the clock, the answers and the
 * scores; phones connect to it over a WebSocket. The rules themselves live in
 * src/features/guess/room/logic.ts (pure and tested); this file only wires
 * them to sockets and alarms.
 *
 *   POST /rooms               from the site's server only (x-rooms-secret):
 *                             { section, label, clues, names } → { code }
 *   GET  /rooms/:code/ws      a phone joins (WebSocket)
 *
 * A room lives in memory while anyone is connected and closes after 30
 * minutes without activity.
 */

import { DurableObject } from "cloudflare:workers";
import type { Named } from "../../../src/lib/guess/judge.ts";
import {
  CODE,
  CLUE_MS_RANGE,
  MIN_CLUES,
  apply,
  newRoom,
  nextWake,
  parseClientMessage,
  roomCode,
  view,
  type Room,
  type RoomClue,
  type RoomEvent,
  type ServerMessage,
} from "../../../src/features/guess/room/logic.ts";

export interface Env {
  ROOMS: DurableObjectNamespace<GameRoom>;
  /** Shared with the site's server, which alone may make rooms. */
  ROOMS_SECRET?: string;
}

/** `clueMs`: each photo's clock, longer for a photo ladder (Guess the Country). */
type NewRoom = { section: string; label: string; clues: RoomClue[]; names: Named[]; clueMs?: number };

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

function readNewRoom(body: unknown): NewRoom | null {
  const b = body as Partial<NewRoom> | null;
  if (!b || typeof b.section !== "string" || typeof b.label !== "string" || !Array.isArray(b.clues) || !Array.isArray(b.names)) return null;
  if (b.clues.length < MIN_CLUES || b.clues.length > 40) return null;
  const clueMs = typeof b.clueMs === "number" && b.clueMs >= CLUE_MS_RANGE[0] && b.clueMs <= CLUE_MS_RANGE[1] ? b.clueMs : undefined;
  return { section: b.section, label: b.label, clues: b.clues, names: b.names, clueMs };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/rooms" && request.method === "POST") {
      if (!env.ROOMS_SECRET || request.headers.get("x-rooms-secret") !== env.ROOMS_SECRET) return json({ error: "Not allowed" }, 403);
      const setup = readNewRoom(await request.json().catch(() => null));
      if (!setup) return json({ error: "Bad room" }, 400);
      // Codes are random; a code still in use is skipped.
      for (let i = 0; i < 8; i++) {
        const code = roomCode(Math.random);
        if (await env.ROOMS.get(env.ROOMS.idFromName(code)).init(code, setup)) return json({ code });
      }
      return json({ error: "No free room codes, try again" }, 503);
    }

    const ws = url.pathname.match(/^\/rooms\/([A-Z]{4})\/ws$/);
    if (ws && CODE.test(ws[1])) {
      if (request.headers.get("Upgrade") !== "websocket") return json({ error: "Expected a WebSocket" }, 426);
      return env.ROOMS.get(env.ROOMS.idFromName(ws[1])).fetch(request);
    }

    return new Response("PLAYGROUND rooms server", { status: url.pathname === "/" ? 200 : 404 });
  },
} satisfies ExportedHandler<Env>;

export class GameRoom extends DurableObject<Env> {
  private room: Room | null = null;
  /** Each open socket and who it speaks for: a connection id until it joins, then the player's id. */
  private sockets = new Map<WebSocket, { id: string; joined: boolean }>();

  /** Makes the room. False if this code is already in use. */
  async init(code: string, setup: NewRoom): Promise<boolean> {
    if (this.room && this.room.phase !== "closed") return false;
    this.room = newRoom(code, setup.section, setup.label, setup.clues, setup.names, Date.now(), setup.clueMs);
    await this.schedule();
    return true;
  }

  async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    if (!this.room || this.room.phase === "closed") {
      this.send(server, { t: "refused", message: "There’s no room with that code. It may have closed." });
      server.close(4404, "No such room");
      return new Response(null, { status: 101, webSocket: client });
    }
    this.sockets.set(server, { id: crypto.randomUUID(), joined: false });
    server.addEventListener("message", (e) => void this.onMessage(server, e.data));
    server.addEventListener("close", () => void this.onClose(server));
    server.addEventListener("error", () => void this.onClose(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  async alarm() {
    if (this.room) await this.dispatch({ type: "tick" });
  }

  private send(ws: WebSocket, message: ServerMessage) {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // Already closed.
    }
  }

  private async onMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const who = this.sockets.get(ws);
    const m = parseClientMessage(data);
    if (!who || !m) return;
    if (m.t === "ping") return this.send(ws, { t: "pong", c: m.c, s: Date.now() });
    if (m.t === "hello") return this.dispatch({ type: "join", name: m.name, token: m.token, newId: who.id });
    if (!who.joined) return;
    if (m.t === "settings") return this.dispatch({ type: "settings", playerId: who.id, photos: m.photos, target: m.target });
    if (m.t === "start") return this.dispatch({ type: "start", playerId: who.id });
    if (m.t === "guess") return this.dispatch({ type: "guess", playerId: who.id, index: m.index, text: m.text, ms: m.ms });
  }

  private async onClose(ws: WebSocket) {
    const who = this.sockets.get(ws);
    this.sockets.delete(ws);
    // A player counts as gone only when none of their connections is open.
    if (who?.joined && ![...this.sockets.values()].some((s) => s.joined && s.id === who.id)) {
      await this.dispatch({ type: "leave", playerId: who.id });
    }
  }

  private async dispatch(event: RoomEvent) {
    if (!this.room) return;
    const before = this.room;
    const { room, replies } = apply(before, event, Date.now());
    this.room = room;

    for (const { to, reply } of replies) {
      for (const [ws, who] of this.sockets) {
        if (who.id !== to) continue;
        this.send(ws, reply);
        if (reply.t === "welcome") {
          // This socket now speaks for the player; an older socket of theirs is let go quietly.
          for (const [other, o] of this.sockets) {
            if (other !== ws && o.joined && o.id === reply.you) {
              this.sockets.delete(other);
              other.close(4000, "Joined from another tab");
            }
          }
          this.sockets.set(ws, { id: reply.you, joined: true });
        }
        if (reply.t === "refused" && !who.joined) ws.close(4403, "Refused");
      }
    }

    if (room !== before) {
      const message = JSON.stringify({ t: "room", room: view(room) } satisfies ServerMessage);
      for (const [ws, who] of this.sockets) {
        if (!who.joined) continue;
        try {
          ws.send(message);
        } catch {
          // Closed meanwhile; its close event tidies up.
        }
      }
    }

    if (room.phase === "closed") {
      for (const ws of this.sockets.keys()) ws.close(4410, "Room closed");
      this.sockets.clear();
      this.room = null;
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.schedule();
  }

  private async schedule() {
    const wake = this.room && nextWake(this.room);
    if (wake) await this.ctx.storage.setAlarm(wake);
  }
}
