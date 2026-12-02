"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { readJSON, writeJSON } from "@/lib/storage";
import type { ClientMessage, Reply, RoomView, ServerMessage } from "./logic";

/*
 * A phone's connection to a live room: joins, keeps the room's state, keeps
 * the phone's clock in step with the server's, and reconnects after a drop.
 */

/**
 * Where phones reach the rooms server. Set NEXT_PUBLIC_ROOMS_URL once it's
 * hosted (e.g. wss://rooms.example.com); locally it's the same machine as
 * the site, on port 8787, so phones on the same Wi-Fi find it too.
 */
export function roomsSocketUrl(code: string) {
  const base = (process.env.NEXT_PUBLIC_ROOMS_URL ?? "").replace(/\/+$/, "");
  if (base) return `${base}/rooms/${code}/ws`;
  const { protocol, hostname } = window.location;
  return `${protocol === "https:" ? "wss" : "ws"}://${hostname}:8787/rooms/${code}/ws`;
}

export const NAME_KEY = "playground:guess-room-name";
const tokenKey = (code: string) => `playground:guess-room:${code}`;

/** This device's secret for a room, so it rejoins as the same player. */
function tokenFor(code: string) {
  const saved = readJSON<string>(tokenKey(code));
  if (saved) return saved;
  const token = crypto.randomUUID();
  writeJSON(tokenKey(code), token);
  return token;
}

export type Status = "connecting" | "open" | "lost" | "refused" | "replaced" | "closed";

/** Close codes from the rooms server that mean "don't try again". */
const FINAL: Record<number, Status> = { 4000: "replaced", 4403: "refused", 4404: "refused", 4410: "closed" };

export function useRoom(code: string, name: string | null, onReply: (reply: Reply) => void) {
  const [status, setStatus] = useState<Status>("connecting");
  const [room, setRoom] = useState<RoomView | null>(null);
  const [you, setYou] = useState<string | null>(null);
  const [refusal, setRefusal] = useState("");
  const socket = useRef<WebSocket | null>(null);
  /** Whether this phone has joined, so a refused action isn't taken for a refused join. */
  const joined = useRef(false);
  /** Server clock minus this phone's clock, from the ping with the shortest round trip. */
  const clock = useRef({ offset: 0, rtt: Infinity });
  const replied = useEffectEvent(onReply);

  const send = useCallback((m: ClientMessage) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }, []);

  /** The server's time now, as best this phone can tell. */
  const serverNow = useCallback(() => Date.now() + clock.current.offset, []);

  useEffect(() => {
    if (name === null) return;
    let stopped = false;
    let retry = 0;
    let retryTimer: number | undefined;
    let pingTimer: number | undefined;
    const token = tokenFor(code);

    const connect = () => {
      setStatus("connecting");
      joined.current = false;
      const ws = new WebSocket(roomsSocketUrl(code));
      socket.current = ws;
      const ping = () => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: "ping", c: Date.now() } satisfies ClientMessage));

      ws.onopen = () => {
        retry = 0;
        clock.current.rtt = Infinity;
        ws.send(JSON.stringify({ t: "hello", name, token } satisfies ClientMessage));
        // A burst of pings to find the clock offset, then one every few seconds to keep it fresh.
        for (let i = 0; i < 5; i++) window.setTimeout(ping, i * 250);
        pingTimer = window.setInterval(ping, 5000);
      };
      ws.onmessage = (e) => {
        let m: ServerMessage;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        if (m.t === "pong") {
          const now = Date.now();
          const rtt = now - m.c;
          // Keep the best sample, but let it age out slowly as networks change.
          if (rtt <= clock.current.rtt + 20) clock.current = { offset: m.s - (m.c + rtt / 2), rtt };
          else clock.current.rtt += 5;
        } else if (m.t === "room") setRoom(m.room);
        else if (m.t === "welcome") {
          joined.current = true;
          setYou(m.you);
          setStatus("open");
        } else if (m.t === "refused" && !joined.current) {
          setRefusal(m.message);
          setStatus("refused");
        } else replied(m);
      };
      ws.onclose = (e) => {
        window.clearInterval(pingTimer);
        if (socket.current === ws) socket.current = null;
        if (stopped) return;
        const final = FINAL[e.code];
        if (final) return setStatus(final);
        setStatus("lost");
        retryTimer = window.setTimeout(connect, Math.min(8000, 1000 * 2 ** retry++));
      };
    };

    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retryTimer);
      window.clearInterval(pingTimer);
      socket.current?.close();
    };
  }, [code, name]);

  return { status, room, you, refusal, send, serverNow };
}
